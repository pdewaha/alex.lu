import { Capacitor } from '@capacitor/core';
import { auth, firebaseConfig } from '../firebase/config.js';

const VAPID_PUBLIC_KEY = (import.meta.env.VITE_VAPID_PUBLIC_KEY || '').trim();
const PUSH_ENDPOINT = `https://europe-west1-${firebaseConfig.projectId}.cloudfunctions.net/pushApi`;

let deferredInstallPrompt = null;
let swRegistration = null;
const installListeners = new Set();

function notifyInstallListeners() {
  for (const fn of installListeners) {
    try {
      fn(deferredInstallPrompt);
    } catch {
      // ignore listener errors
    }
  }
}

export function isNativeCapacitor() {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function isStandalonePwa() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches === true ||
    window.navigator?.standalone === true
  );
}

export function isIosDevice() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

export function isIosSafari() {
  if (!isIosDevice()) return false;
  const ua = navigator.userAgent || '';
  // Exclude Chrome / Firefox / Edge / Opera iOS wrappers when detecting Safari
  return /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
}

export function isAndroidDevice() {
  if (typeof navigator === 'undefined') return false;
  return /Android/i.test(navigator.userAgent || '');
}

export function isMobileDevice() {
  return isIosDevice() || isAndroidDevice();
}

export function getDeferredInstallPrompt() {
  return deferredInstallPrompt;
}

export function subscribeInstallPrompt(cb) {
  installListeners.add(cb);
  cb(deferredInstallPrompt);
  return () => installListeners.delete(cb);
}

export async function triggerNativeInstallPrompt() {
  if (!deferredInstallPrompt) return { outcome: 'unavailable' };
  const promptEvent = deferredInstallPrompt;
  deferredInstallPrompt = null;
  notifyInstallListeners();
  await promptEvent.prompt();
  const choice = await promptEvent.userChoice.catch(() => ({ outcome: 'dismissed' }));
  return choice;
}

export function initPwaShell() {
  if (typeof window === 'undefined' || isNativeCapacitor()) return;

  // Add helper body class when running installed as a standalone PWA
  const syncStandaloneClass = () => {
    const standalone = isStandalonePwa();
    document.body?.classList.toggle('ax-pwa-standalone', standalone);
    document.documentElement?.classList.toggle('ax-pwa-standalone', standalone);
  };
  if (document.body) {
    syncStandaloneClass();
  } else {
    window.addEventListener('DOMContentLoaded', syncStandaloneClass, { once: true });
  }

  // Capture Android 1-tap install event on mobile only (never nag desktop Windows/Mac users)
  window.addEventListener('beforeinstallprompt', (e) => {
    if (!isMobileDevice()) return;
    e.preventDefault();
    deferredInstallPrompt = e;
    notifyInstallListeners();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    notifyInstallListeners();
    syncStandaloneClass();
  });

  // Register Service Worker (required for offline shell + iOS/Android Web Push)
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .then((reg) => {
          swRegistration = reg;
        })
        .catch((err) => {
          console.warn('SW registration skipped:', err?.message || err);
        });
    });

    // Handle deep-link messages from notification clicks
    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event.data?.type === 'ALEX_NAVIGATE' && event.data.url) {
        const target = String(event.data.url);
        if (window.location.pathname !== target) {
          window.history.pushState({}, '', target);
          window.dispatchEvent(new PopStateEvent('popstate'));
        }
      }
    });
  }
}

export function syncAppBadge(count = 0) {
  if (typeof navigator === 'undefined') return;
  const n = Math.max(0, Number(count) || 0);
  if (n > 0 && typeof navigator.setAppBadge === 'function') {
    navigator.setAppBadge(n).catch(() => {});
  } else if (n === 0 && typeof navigator.clearAppBadge === 'function') {
    navigator.clearAppBadge().catch(() => {});
  }
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const out = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    out[i] = rawData.charCodeAt(i);
  }
  return out;
}

async function getReadySwRegistration() {
  if (!('serviceWorker' in navigator)) return null;
  if (swRegistration) return swRegistration;
  try {
    const existing = await navigator.serviceWorker.getRegistration('/');
    if (existing) {
      swRegistration = existing;
      return existing;
    }
    swRegistration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    return await navigator.serviceWorker.ready;
  } catch {
    return null;
  }
}

async function callPushApi(action, payload = {}) {
  const user = auth.currentUser;
  if (!user) throw new Error('Login néideg.');
  const idToken = await user.getIdToken();
  const res = await fetch(PUSH_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`
    },
    body: JSON.stringify({ action, ...payload })
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.ok) {
    throw new Error(json.error || 'Push API Feeler.');
  }
  return json;
}

export async function getWebPushState() {
  if (typeof window === 'undefined' || isNativeCapacitor()) {
    return { supported: false, iosNeedsInstall: false, permission: 'unsupported', subscribed: false };
  }

  // On iOS, Web Push ONLY becomes available once installed to Home Screen (standalone mode)
  if (isIosDevice() && !isStandalonePwa()) {
    return { supported: false, iosNeedsInstall: true, permission: 'default', subscribed: false };
  }

  const supported =
    'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (!supported) {
    return { supported: false, iosNeedsInstall: false, permission: 'unsupported', subscribed: false };
  }

  const permission = Notification.permission;
  let subscribed = false;
  try {
    const reg = await getReadySwRegistration();
    const sub = await reg?.pushManager?.getSubscription();
    subscribed = Boolean(sub);
  } catch {
    subscribed = false;
  }

  return { supported: true, iosNeedsInstall: false, permission, subscribed };
}

function getActiveLang() {
  try {
    const saved = localStorage.getItem('alex_lu_lang');
    if (saved && ['lu', 'fr', 'de', 'en'].includes(saved)) return saved;
  } catch {
    // ignore
  }
  const nav = (navigator.language || '').toLowerCase().split(/[-_]/)[0];
  if (nav === 'lb' || nav === 'lu') return 'lu';
  if (nav === 'fr' || nav === 'de' || nav === 'en') return nav;
  return 'lu';
}

const PUSH_CLIENT_ERR = {
  denied: {
    en: 'Notifications were denied or blocked (not available in Private/Incognito windows).',
    lu: 'Notifikatioune goufen ofgeleent oder blockéiert (net méiglech am Privat-Modus).',
    fr: 'Notifications refusées ou bloquées (indisponibles en navigation privée).',
    de: 'Benachrichtigungen wurden abgelehnt oder blockiert (im Privatmodus nicht verfügbar).'
  },
  unsupported: {
    en: 'This browser does not support Web Push notifications.',
    lu: 'Dëse Browser ënnerstëtzt keng Push-Notifikatiounen.',
    fr: 'Ce navigateur ne prend pas en charge les notifications push.',
    de: 'Dieser Browser unterstützt keine Push-Benachrichtigungen.'
  }
};

export async function enableWebPush() {
  const lang = getActiveLang();
  if (isIosDevice() && !isStandalonePwa()) {
    throw new Error('Op iPhone muss alex.lu als éischt op den Home Screen bäigefüügt ginn.');
  }
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    throw new Error(PUSH_CLIENT_ERR.unsupported[lang] || PUSH_CLIENT_ERR.unsupported.en);
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error(PUSH_CLIENT_ERR.denied[lang] || PUSH_CLIENT_ERR.denied.en);
  }

  let publicKey = VAPID_PUBLIC_KEY;
  if (!publicKey) {
    const keyRes = await callPushApi('publicKey');
    publicKey = keyRes.publicKey || '';
  }
  if (!publicKey) {
    throw new Error('VAPID Public Key feelt.');
  }

  const reg = await getReadySwRegistration();
  if (!reg) throw new Error('Service Worker net bereet.');

  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey)
    });
  }

  const subJson = sub.toJSON();
  await callPushApi('subscribe', {
    subscription: {
      endpoint: subJson.endpoint,
      keys: subJson.keys
    },
    lang,
    platform: isIosDevice() ? 'ios-pwa' : isAndroidDevice() ? 'android-pwa' : 'web'
  });

  return { ok: true, subscribed: true };
}

export async function disableWebPush() {
  const reg = await getReadySwRegistration();
  const sub = await reg?.pushManager?.getSubscription();
  if (sub) {
    const endpoint = sub.endpoint;
    await sub.unsubscribe().catch(() => {});
    if (auth.currentUser) {
      await callPushApi('unsubscribe', { endpoint }).catch(() => {});
    }
  }
  return { ok: true, subscribed: false };
}

export async function sendTestWebPush() {
  return callPushApi('test');
}
