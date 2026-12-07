import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { Browser } from '@capacitor/browser';
import { Share } from '@capacitor/share';

const DEV_GOD_COOKIE = 'alex_lu_god';
const DEV_GOD_GATE_ENABLED = import.meta.env.VITE_DEV_GOD_GATE === 'true';
const OBSIDIAN_BG = '#111114';

let initialized = false;

function ensureNativeDevGodCookie() {
  if (!DEV_GOD_GATE_ENABLED) return;
  try {
    const secure = window.location.protocol === 'https:' ? '; Secure' : '';
    const maxAge = 60 * 60 * 24 * 180;
    document.cookie = `${DEV_GOD_COOKIE}=1; path=/; max-age=${maxAge}; SameSite=Lax${secure}`;
  } catch {
    // ignore cookie errors in restricted contexts
  }
}

function addNativeBodyClass() {
  const apply = () => {
    document.body?.classList.add('ax-native-app');
  };
  if (document.body) {
    apply();
  } else {
    window.addEventListener('DOMContentLoaded', apply, { once: true });
  }
}

function routeFromAppUrl(rawUrl) {
  if (!rawUrl) return;
  try {
    const parsed = new URL(rawUrl);
    const allowedHosts = new Set([window.location.hostname, 'dev.alex.lu']);
    if (!allowedHosts.has(parsed.hostname)) return;

    const target = `${parsed.pathname || '/'}${parsed.search || ''}${parsed.hash || ''}`;
    const current = `${window.location.pathname || '/'}${window.location.search || ''}${window.location.hash || ''}`;

    if (parsed.pathname.startsWith('/auth/magic') || parsed.pathname.startsWith('/auth/invite')) {
      Browser.close().catch(() => {});
      if (target !== current) {
        window.location.assign(target);
      }
      return;
    }

    if (target !== current) {
      window.history.pushState({}, '', target);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  } catch {
    // ignore malformed deep links
  }
}

/**
 * Initialize Capacitor native shell behaviors.
 * Safe no-op on standard web browsers.
 * Must be called synchronously before React mounts so dev god-gate cookie is ready.
 */
export function initNativeShell() {
  if (initialized || !Capacitor.isNativePlatform()) return;
  initialized = true;

  // Synchronous setup before React first render
  addNativeBodyClass();
  ensureNativeDevGodCookie();

  // Configure dark obsidian StatusBar
  StatusBar.setOverlaysWebView({ overlay: false }).catch(() => {});
  StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
  StatusBar.setBackgroundColor({ color: OBSIDIAN_BG }).catch(() => {});

  // Handle Android hardware Back button cleanly
  App.addListener('backButton', () => {
    if (window.history.length > 1) {
      window.history.back();
    } else {
      App.exitApp();
    }
  }).catch(() => {});

  // Handle Android App Links while app is warm/running
  App.addListener('appUrlOpen', ({ url }) => {
    routeFromAppUrl(url);
  }).catch(() => {});

  // Handle Android App Link on cold launch if URL wasn't already loaded
  App.getLaunchUrl()
    .then((launch) => {
      if (launch?.url) {
        routeFromAppUrl(launch.url);
      }
    })
    .catch(() => {});
}

export async function openExternalUrl(url) {
  if (!url) return;
  if (Capacitor.isNativePlatform()) {
    await Browser.open({ url, toolbarColor: OBSIDIAN_BG });
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export async function shareNative({ title, text, url }) {
  if (Capacitor.isNativePlatform()) {
    return Share.share({ title, text, url });
  }
  if (navigator.share) {
    return navigator.share({ title, text, url });
  }
  return null;
}
