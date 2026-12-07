import {
  sendSignInLinkToEmail,
  isSignInWithEmailLink,
  signInWithEmailLink,
  signInWithCustomToken,
  onAuthStateChanged,
  signOut
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  increment,
  arrayUnion,
  arrayRemove,
  runTransaction,
  serverTimestamp,
  Timestamp
} from 'firebase/firestore';
import {
  ref as rtdbRef,
  set as rtdbSet,
  push as rtdbPush,
  onValue,
  onDisconnect,
  query as rtdbQuery,
  orderByChild,
  limitToLast
} from 'firebase/database';
import {
  ref as storageRef,
  uploadBytes,
  getDownloadURL
} from 'firebase/storage';
import { auth, db, rtdb, storage, firebaseConfig } from './config.js';
import { getDefaultAvatar, isDefaultAvatarUrl, resolveAvatarUrl } from '../utils/defaultAvatar.js';

export const CATEGORIES = {
  1: 'Disco & Club',
  2: 'Cafe & Pubs',
  3: 'Baaler & Fester',
  4: 'Open Air & Live',
  5: 'Divers'
};

const MAGIC_EMAIL_KEY = 'alex_lu_magic_email';
const SID_KEY = 'alex_lu_sid';

export function getSessionId() {
  try {
    let sid = sessionStorage.getItem(SID_KEY);
    if (!sid) {
      sid = `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
      sessionStorage.setItem(SID_KEY, sid);
    }
    return sid;
  } catch {
    return 's_fallback';
  }
}

export function dayKey(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return d.toISOString().slice(0, 10);
}

export function tsToIso(val) {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'number') return new Date(val).toISOString();
  if (typeof val?.toDate === 'function') return val.toDate().toISOString();
  if (typeof val?.seconds === 'number') return new Date(val.seconds * 1000).toISOString();
  return '';
}

function viewsFieldForDays(days) {
  if (Number(days) <= 3) return 'views3d';
  if (Number(days) >= 14) return 'views14d';
  return 'views7d';
}

function pairIdFor(uidA, uidB) {
  return [uidA, uidB].sort().join('_');
}

// ============================================================================
// 1. PASSWORDLESS MAGIC LINK AUTH (Firebase Auth Email Link)
// ============================================================================
export async function sendMagicLink(rawEmail) {
  const email = String(rawEmail || '').trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Gëff eng gülteg Email-Adress an.');
  }

  let lang = 'lu';
  try {
    lang = localStorage.getItem('alex_lu_lang') || 'lu';
  } catch {
    // ignore
  }

  const endpoint = `https://europe-west1-${firebaseConfig.projectId}.cloudfunctions.net/sendMagicLinkEmail`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email,
      continueOrigin: window.location.origin,
      lang
    })
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.ok) {
    throw new Error(json.error || 'Login momentan net méiglech.');
  }
  try {
    localStorage.setItem(MAGIC_EMAIL_KEY, email);
  } catch {
    // ignore storage errors
  }
  return { ok: true, email };
}

export function isPendingMagicLink() {
  return isSignInWithEmailLink(auth, window.location.href);
}

export function getSavedMagicEmail() {
  try {
    const stored = localStorage.getItem(MAGIC_EMAIL_KEY);
    if (stored) return stored;
  } catch {
    // ignore
  }
  try {
    const params = new URLSearchParams(window.location.search);
    const enc = params.get('e');
    if (enc) return decodeURIComponent(escape(atob(enc)));
  } catch {
    // ignore malformed param
  }
  return '';
}

export async function completeMagicLinkWithEmail(email) {
  const clean = String(email || '').trim().toLowerCase();
  if (!clean) {
    throw new Error('Gëff eng gülteg Email-Adress an.');
  }
  const cred = await signInWithEmailLink(auth, clean, window.location.href);
  try {
    localStorage.removeItem(MAGIC_EMAIL_KEY);
  } catch {
    // ignore
  }
  return await ensureUserProfile(cred.user);
}

export async function verifyEmailOtp(rawEmail, rawCode) {
  const email = String(rawEmail || '').trim().toLowerCase();
  const code = String(rawCode || '').replace(/\D/g, '').slice(0, 6);
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Gëff eng gülteg Email-Adress an.');
  }
  if (code.length !== 6) {
    throw new Error('Gëff de 6-stellegen Code an.');
  }

  let lang = 'lu';
  try {
    lang = localStorage.getItem('alex_lu_lang') || 'lu';
  } catch {
    // ignore
  }

  const endpoint = `https://europe-west1-${firebaseConfig.projectId}.cloudfunctions.net/verifyEmailOtp`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, code, lang })
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.ok || (!json.emailLink && !json.customToken)) {
    throw new Error(json.error || 'Code ongülteg oder ofgelaf.');
  }

  const cred = json.emailLink
    ? await signInWithEmailLink(auth, email, json.emailLink)
    : await signInWithCustomToken(auth, json.customToken);
  try {
    localStorage.removeItem(MAGIC_EMAIL_KEY);
  } catch {
    // ignore
  }
  return await ensureUserProfile(cred.user);
}

export function getPendingInviteToken() {
  if (typeof window === 'undefined') return '';
  if (!window.location.pathname.startsWith('/auth/invite')) return '';
  try {
    const params = new URLSearchParams(window.location.search);
    const t = String(params.get('t') || '').trim().toLowerCase().replace(/[^a-f0-9]/g, '');
    return t.length >= 32 && t.length <= 64 ? t : '';
  } catch {
    return '';
  }
}

export async function redeemInviteToken(token) {
  const cleanToken = String(token || '').trim().toLowerCase().replace(/[^a-f0-9]/g, '');
  if (cleanToken.length < 32 || cleanToken.length > 64) {
    throw new Error('Invite-Link ongülteg oder ofgelaf.');
  }
  let lang = 'lu';
  try {
    lang = localStorage.getItem('alex_lu_lang') || 'lu';
  } catch {
    // ignore
  }
  const endpoint = `https://europe-west1-${firebaseConfig.projectId}.cloudfunctions.net/verifyEmailOtp`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'redeemInvite', inviteToken: cleanToken, lang })
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.ok || !json.emailLink || !json.email) {
    throw new Error(json.error || 'Invite-Link ongülteg oder ofgelaf.');
  }
  const cred = await signInWithEmailLink(auth, json.email, json.emailLink);
  return await ensureUserProfile(cred.user);
}

async function fetchMyWaitlistPreFill(fbUser) {
  try {
    const idToken = await fbUser.getIdToken();
    const endpoint = `https://europe-west1-${firebaseConfig.projectId}.cloudfunctions.net/adminApi`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`
      },
      body: JSON.stringify({ action: 'claimWaitlistProfile' })
    });
    const json = await res.json().catch(() => ({}));
    return res.ok && json.ok && json.profile ? json.profile : null;
  } catch {
    return null;
  }
}

export function getPublicName(u, maxLen = 40) {
  const raw = String(u?.displayName || '').trim() || String(u?.username || '').trim() || 'Member';
  return raw.slice(0, maxLen);
}

export async function ensureUserProfile(fbUser) {
  if (!fbUser) return null;
  const userRef = doc(db, 'users', fbUser.uid);
  const snap = await getDoc(userRef);
  if (snap.exists()) {
    const existing = { uid: snap.id, ...snap.data() };
    // If the user previously landed with incomplete onboarding (gender === '-'), auto-hydrate from their waitlist entry!
    if (existing.gender === '-' || !existing.displayName?.trim()) {
      const wl = await fetchMyWaitlistPreFill(fbUser);
      if (wl && wl.displayName && (wl.gender === 'm' || wl.gender === 'f')) {
        const patch = {
          displayName: wl.displayName,
          gender: wl.gender,
          age: wl.age,
          isSingle: wl.isSingle,
          lastSeenAt: serverTimestamp()
        };
        if (wl.avatarUrl) {
          patch.avatarUrl = wl.avatarUrl;
          rtdbSet(rtdbRef(rtdb, `avatars/${fbUser.uid}`), wl.avatarUrl).catch(() => {});
        }
        rtdbSet(rtdbRef(rtdb, `names/${fbUser.uid}`), wl.displayName.slice(0, 60)).catch(() => {});
        await updateDoc(userRef, patch).catch(() => {});
        return { ...existing, ...patch };
      }
    }
    const liveName = String(existing.displayName || '').trim();
    if (liveName) {
      rtdbSet(rtdbRef(rtdb, `names/${fbUser.uid}`), liveName.slice(0, 60)).catch(() => {});
    }
    return existing;
  }

  // First-time magic-link user -> check if they pre-registered on the Waiting List so they don't have to re-type!
  const wl = await fetchMyWaitlistPreFill(fbUser);

  const email = (fbUser.email || '').toLowerCase();
  const preferredBase = wl?.displayName
    ? wl.displayName
        .toLowerCase()
        .replace(/[^a-z0-9._-]/g, '_')
        .replace(/_+/g, '_')
        .replace(/^_|_$/g, '')
        .slice(0, 18)
    : '';
  const baseHandle =
    (preferredBase.length >= 2 ? preferredBase : (email.split('@')[0] || 'member').replace(/[^a-z0-9_]/gi, '_').slice(0, 18)) ||
    'member';
  let username = baseHandle;
  let suffix = 1;
  while (true) {
    const check = await getDoc(doc(db, 'usernames', username.toLowerCase()));
    if (!check.exists()) break;
    username = `${baseHandle}_${suffix++}`;
  }

  const initialGender = wl?.gender || '-';
  const avatarUrl = wl?.avatarUrl || fbUser.photoURL || getDefaultAvatar(initialGender, fbUser.uid);

  const newProfile = {
    uid: fbUser.uid,
    username,
    usernameLower: username.toLowerCase(),
    displayName: wl?.displayName || fbUser.displayName || username,
    gender: initialGender,
    age: wl?.age || 22,
    homeTown: 'Stadt',
    profession: '',
    bio: 'Nei op alex.lu! Moien alleguer!',
    avatarUrl,
    isSingle: wl ? Boolean(wl.isSingle) : true,
    partnerPref: { gender: '-', ageRange: '', intention: '', looklike: '' },
    views3d: 0,
    views7d: 0,
    views14d: 0,
    viewsTotal: 0,
    propsCount: 0,
    goingEventIds: [],
    goingThisWeekend: false,
    nextEvent: null,
    lastSeenAt: serverTimestamp(),
    createdAt: serverTimestamp()
  };

  await setDoc(doc(db, 'usernames', username.toLowerCase()), {
    uid: fbUser.uid,
    createdAt: serverTimestamp()
  });
  await setDoc(userRef, newProfile);
  if (newProfile.displayName) {
    rtdbSet(rtdbRef(rtdb, `names/${fbUser.uid}`), String(newProfile.displayName).slice(0, 60)).catch(() => {});
  }
  await setDoc(doc(db, 'userPrivate', fbUser.uid), {
    email,
    unreadNotifs: 0,
    unreadAms: 0,
    pendingFriendCount: 0
  });
  if (wl?.avatarUrl) {
    rtdbSet(rtdbRef(rtdb, `avatars/${fbUser.uid}`), wl.avatarUrl).catch(() => {});
  }

  const created = await getDoc(userRef);
  return { uid: created.id, ...created.data(), isNewUser: true };
}

export function subscribeAuth(callback) {
  return onAuthStateChanged(auth, async (fbUser) => {
    if (!fbUser) {
      callback(null);
      return;
    }
    try {
      const profile = await ensureUserProfile(fbUser);
      callback(profile);
    } catch (e) {
      console.error('Auth profile load error:', e);
      callback(null);
    }
  });
}

export async function signOutUser() {
  const sid = getSessionId();
  await rtdbSet(rtdbRef(rtdb, `presence/sessions/${sid}`), {
    uid: null,
    connectedAt: Date.now()
  }).catch(() => {});
  await signOut(auth);
}

// ============================================================================
// 2. REALTIME DATABASE: LIVE PRESENCE (onDisconnect + Heartbeat) + LIVE SHOUTBOX
// ============================================================================
const PRESENCE_HEARTBEAT_MS = 2 * 60 * 1000;      // Refresh lastActiveAt every 2 min while visible
const PRESENCE_STALE_MS = 10 * 60 * 1000;         // Drop heartbeat sessions idle/dead > 10 min
const PRESENCE_LEGACY_STALE_MS = 30 * 60 * 1000;  // Drop legacy sessions (no lastActiveAt) > 30 min

function isPresenceSessionFresh(s, nowMs = Date.now()) {
  if (!s || typeof s !== 'object') return false;
  if (typeof s.lastActiveAt === 'number' && s.lastActiveAt > 0) {
    return nowMs - s.lastActiveAt <= PRESENCE_STALE_MS;
  }
  const connected = Number(s.connectedAt || 0);
  return connected > 0 && nowMs - connected <= PRESENCE_LEGACY_STALE_MS;
}

export function connectPresence(currentUser) {
  const sid = getSessionId();
  const sessRef = rtdbRef(rtdb, `presence/sessions/${sid}`);
  const connRef = rtdbRef(rtdb, '.info/connected');

  const connectedAt = Date.now();
  let isConnected = false;
  let lastWriteAt = 0;

  const buildPayload = () => {
    const now = Date.now();
    return currentUser
      ? {
          uid: currentUser.uid,
          username: getPublicName(currentUser),
          gender: currentUser.gender || '-',
          age: currentUser.age || 22,
          avatarUrl: currentUser.avatarUrl || getDefaultAvatar(currentUser.gender, currentUser.uid),
          connectedAt,
          lastActiveAt: now
        }
      : {
          uid: null,
          connectedAt,
          lastActiveAt: now
        };
  };

  const publish = (force = false) => {
    if (!isConnected) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    const now = Date.now();
    if (!force && now - lastWriteAt < 60_000) return;
    lastWriteAt = now;
    onDisconnect(sessRef)
      .remove()
      .then(() => rtdbSet(sessRef, buildPayload()))
      .catch(() => {});
  };

  const unsub = onValue(connRef, (snap) => {
    isConnected = snap.val() === true;
    if (isConnected) {
      publish(true);
    }
  });

  const heartbeatTimer = setInterval(() => {
    publish(true);
  }, PRESENCE_HEARTBEAT_MS);

  const onActivity = () => publish(false);
  const onVisibility = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      publish(true);
    }
  };
  const onPageHide = () => {
    rtdbSet(sessRef, null).catch(() => {});
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', onActivity, { passive: true });
    window.addEventListener('keydown', onActivity, { passive: true });
    window.addEventListener('pagehide', onPageHide);
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibility);
  }

  return () => {
    clearInterval(heartbeatTimer);
    unsub();
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointerdown', onActivity);
      window.removeEventListener('keydown', onActivity);
      window.removeEventListener('pagehide', onPageHide);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibility);
    }
  };
}

export function subscribePresence(callback) {
  const sessionsRef = rtdbRef(rtdb, 'presence/sessions');
  let latestRaw = {};

  const emit = () => {
    const nowMs = Date.now();
    const entries = Object.values(latestRaw || {});
    const byUser = new Map();
    let anonymousCount = 0;

    for (const s of entries) {
      if (!isPresenceSessionFresh(s, nowMs)) continue;
      if (s.uid) {
        const prev = byUser.get(s.uid);
        if (!prev || (s.lastActiveAt || s.connectedAt) > (prev.lastActiveAt || prev.connectedAt)) {
          byUser.set(s.uid, s);
        }
      } else {
        anonymousCount += 1;
      }
    }

    const registered = Array.from(byUser.values()).sort((a, b) => (a.connectedAt || 0) - (b.connectedAt || 0));
    callback({
      totalCount: registered.length + anonymousCount,
      registeredCount: registered.length,
      anonymousCount,
      registered,
      onlineUidSet: new Set(registered.map((u) => u.uid))
    });
  };

  const unsub = onValue(sessionsRef, (snap) => {
    latestRaw = snap.val() || {};
    emit();
  });

  // Re-evaluate freshness every 60s so expired/orphaned sessions drop off automatically
  const sweepTimer = setInterval(emit, 60_000);

  return () => {
    clearInterval(sweepTimer);
    unsub();
  };
}

export function subscribeShoutbox(callback) {
  const q = rtdbQuery(rtdbRef(rtdb, 'shoutbox'), orderByChild('createdAt'), limitToLast(25));
  return onValue(q, (snap) => {
    const val = snap.val() || {};
    const rows = Object.entries(val)
      .map(([id, item]) => ({ idpost: id, ...item }))
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    callback(rows);
  });
}

export async function postShout(currentUser, message) {
  if (!currentUser) throw new Error('Login néideg fir am Forum ze schreiwen.');
  const clean = String(message || '').trim().slice(0, 400);
  if (!clean) throw new Error('Schreif eng Noricht.');
  await rtdbPush(rtdbRef(rtdb, 'shoutbox'), {
    uid: currentUser.uid,
    username: getPublicName(currentUser),
    avatarUrl: currentUser.avatarUrl || '/assets/avatars/avatar-1.jpg',
    age: currentUser.age || 22,
    gender: currentUser.gender || '-',
    isSingle: Boolean(currentUser.isSingle),
    message: clean,
    createdAt: Date.now()
  });
}

export async function toggleShoutHype(postId, currentlyHyped, currentUser) {
  if (!currentUser) throw new Error('Login néideg fir ze hypen.');
  if (!postId) return false;
  await rtdbSet(rtdbRef(rtdb, `shoutbox/${postId}/hypes/${currentUser.uid}`), currentlyHyped ? null : true);
  return !currentlyHyped;
}

export async function toggleCommentHype(pathSegments, currentlyHyped, currentUser) {
  if (!currentUser) throw new Error('Login néideg fir ze hypen.');
  if (!Array.isArray(pathSegments) || pathSegments.length < 2) return false;
  const targetRef = doc(db, ...pathSegments.map(String));
  await updateDoc(targetRef, {
    hypeUids: currentlyHyped ? arrayRemove(currentUser.uid) : arrayUnion(currentUser.uid)
  });
  return !currentlyHyped;
}

// ============================================================================
// 3. REALTIME NOTIFICATION BELL FEED (users/{uid}/notifications)
// ============================================================================
export function subscribeNotifications(uid, callback) {
  if (!uid) return () => {};
  const q = query(
    collection(db, 'users', uid, 'notifications'),
    orderBy('createdAt', 'desc'),
    limit(30)
  );
  return onSnapshot(q, (snap) => {
    const items = snap.docs.map((d) => ({ idnotif: d.id, ...d.data() }));
    callback({
      notifications: items,
      unreadCount: items.filter((n) => !n.read).length
    });
  });
}

export async function pushNotification({ recipientUid, actor, type, targetType = 'user', targetId = '', message }) {
  if (!recipientUid || !actor || recipientUid === actor.uid) return;
  try {
    await addDoc(collection(db, 'users', recipientUid, 'notifications'), {
      actorUid: actor.uid,
      actorName: getPublicName(actor),
      actorAvatar: actor.avatarUrl || '/assets/avatars/avatar-1.jpg',
      type,
      targetType,
      targetId: String(targetId || ''),
      message: String(message || '').slice(0, 220),
      read: false,
      createdAt: serverTimestamp()
    });
  } catch (e) {
    console.warn('Notification push skipped:', e.message);
  }
}

export async function markNotificationRead(uid, notifId) {
  if (!uid || !notifId) return;
  await updateDoc(doc(db, 'users', uid, 'notifications', notifId), { read: true });
}

export async function markAllNotificationsRead(uid, notifications) {
  if (!uid) return;
  const unread = (notifications || []).filter((n) => !n.read);
  await Promise.all(
    unread.map((n) => updateDoc(doc(db, 'users', uid, 'notifications', n.idnotif), { read: true }))
  );
}

// ============================================================================
// 4. SLIDING-WINDOW VIEW COUNTER (10-min dedupe + daily buckets + parent docs)
// ============================================================================
export async function recordView(targetType, targetId, currentUser) {
  if (!targetId) return false;
  const dedupeKey = `ax_v_${targetType}_${targetId}`;
  try {
    const prev = Number(sessionStorage.getItem(dedupeKey) || '0');
    if (prev && Date.now() - prev < 10 * 60_000) return false;
    sessionStorage.setItem(dedupeKey, String(Date.now()));
  } catch {
    // ignore storage limits
  }

  // Only signed-in users write directly under strict rules (Cloud Function handles anon in prod)
  if (!currentUser) return false;
  if (targetType === 'user' && currentUser.uid === targetId) return false;

  const today = dayKey(0);
  const bucketId = `${targetType}_${targetId}_${today}`;
  const expireAt = Timestamp.fromMillis(Date.now() + 21 * 86_400_000);

  try {
    await setDoc(
      doc(db, 'viewBuckets', bucketId),
      {
        targetType,
        targetId,
        dateKey: today,
        views: increment(1),
        expireAt
      },
      { merge: true }
    );

    const parentCol = targetType === 'picture' ? 'pictures' : 'users';
    await updateDoc(doc(db, parentCol, targetId), {
      views3d: increment(1),
      views7d: increment(1),
      views14d: increment(1),
      viewsTotal: increment(1)
    });

    if (targetType === 'picture') {
      await setDoc(doc(db, 'pictures', targetId, 'visitors', currentUser.uid), {
        visitorUid: currentUser.uid,
        username: getPublicName(currentUser),
        avatarUrl: currentUser.avatarUrl || '/assets/avatars/avatar-1.jpg',
        age: currentUser.age || 22,
        gender: currentUser.gender || '-',
        isSingle: Boolean(currentUser.isSingle),
        visitedAt: serverTimestamp()
      });
    } else if (targetType === 'user') {
      await setDoc(doc(db, 'users', targetId, 'fans', currentUser.uid), {
        visitorUid: currentUser.uid,
        username: getPublicName(currentUser),
        avatarUrl: currentUser.avatarUrl || '/assets/avatars/avatar-1.jpg',
        age: currentUser.age || 22,
        gender: currentUser.gender || '-',
        isSingle: Boolean(currentUser.isSingle),
        visitedAt: serverTimestamp()
      });
    }
    return true;
  } catch (e) {
    console.warn('View record skipped:', e.message);
    return false;
  }
}

// ============================================================================
// 5. FRONTPAGE, RAIL, EVENTS, PICTURES & CHARTS QUERIES
// ============================================================================
export async function fetchRandomSneakPhoto() {
  const r = Math.random();
  let snap = await getDocs(
    query(
      collection(db, 'pictures'),
      where('hidden', '==', false),
      where('randomKey', '>=', r),
      orderBy('randomKey', 'asc'),
      limit(1)
    )
  );
  if (snap.empty) {
    snap = await getDocs(
      query(
        collection(db, 'pictures'),
        where('hidden', '==', false),
        orderBy('randomKey', 'asc'),
        limit(1)
      )
    );
  }
  if (snap.empty) return null;
  const d = snap.docs[0];
  return { id: d.id, ...d.data() };
}

function buildHybridEvents(rawEvents, count = 4, latestUploadByEventId = null) {
  const today = dayKey(0);
  const toMs = (ev) => {
    if (typeof ev.eventDate?.toMillis === 'function') return ev.eventDate.toMillis();
    if (typeof ev.eventDate?.seconds === 'number') return ev.eventDate.seconds * 1000;
    const parsed = Date.parse(ev.dateKey || '');
    return Number.isNaN(parsed) ? 0 : parsed;
  };
  const uploadMs = (ev) => (latestUploadByEventId?.get(ev.id) || 0);

  // 1. Real photo albums always take priority — most recently uploaded photos first, then eventDate desc
  const withPhotos = rawEvents
    .filter((ev) => Number(ev.pictureCount || 0) > 0)
    .sort((a, b) => {
      const ua = uploadMs(a);
      const ub = uploadMs(b);
      if (ua !== ub) return ub - ua;
      return toMs(b) - toMs(a);
    })
    .map((ev) => ({ ...ev, isUpcomingTeaser: false }));

  // 2. Soonest upcoming 0-photo events backfill any remaining slots (tonight / this weekend first, never far-future)
  const upcomingEmpty = rawEvents
    .filter((ev) => Number(ev.pictureCount || 0) === 0 && (ev.dateKey || '') >= today)
    .sort((a, b) => toMs(a) - toMs(b))
    .map((ev) => ({ ...ev, isUpcomingTeaser: true }));

  const seen = new Set();
  const ordered = [];
  for (const ev of [...withPhotos, ...upcomingEmpty]) {
    if (seen.has(ev.id)) continue;
    seen.add(ev.id);
    ordered.push(ev);
    if (ordered.length >= count) break;
  }

  // Final safety fallback if fewer than `count` items exist total
  if (ordered.length < count) {
    for (const ev of rawEvents) {
      if (seen.has(ev.id)) continue;
      seen.add(ev.id);
      ordered.push({ ...ev, isUpcomingTeaser: Number(ev.pictureCount || 0) === 0 });
      if (ordered.length >= count) break;
    }
  }

  return { ordered, withPhotos, upcomingEmpty };
}

export async function fetchRailBootstrap(currentUser) {
  const [evsSnap, picsSnap, globalSnap] = await Promise.all([
    getDocs(query(collection(db, 'events'), orderBy('eventDate', 'desc'), limit(60))),
    getDocs(query(collection(db, 'pictures'), where('hidden', '==', false), orderBy('createdAt', 'desc'), limit(6))),
    getDoc(doc(db, 'counters', 'global'))
  ]);

  let friends = [];
  let unreadAms = 0;

  if (currentUser) {
    const [fSnap, amsSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, 'friendships'),
          where('users', 'array-contains', currentUser.uid),
          where('status', '==', 'friend')
        )
      ),
      getDocs(
        query(
          collection(db, 'ams'),
          where('recipientUid', '==', currentUser.uid),
          where('archived', '==', false),
          where('deletedByRecipient', '==', false),
          orderBy('createdAt', 'desc'),
          limit(40)
        )
      )
    ]);

    friends = fSnap.docs
      .map((d) => {
        const data = d.data();
        const otherUid = (data.users || []).find((u) => u !== currentUser.uid);
        const p = data.profiles?.[otherUid] || {};
        return otherUid ? { uid: otherUid, username: p.username || 'Member', avatarUrl: p.avatarUrl || '', age: p.age || 22 } : null;
      })
      .filter(Boolean);

    unreadAms = amsSnap.docs.filter((d) => !d.data().read).length;
  }

  const railPics = picsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const latestUploadByEvent = new Map();
  for (const p of railPics) {
    if (!p.eventId || latestUploadByEvent.has(p.eventId)) continue;
    const ms = p.createdAt?.toMillis ? p.createdAt.toMillis() : (p.createdAt?.seconds ? p.createdAt.seconds * 1000 : Date.now());
    latestUploadByEvent.set(p.eventId, ms);
  }

  const allEvents = evsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const { ordered: railEvents } = buildHybridEvents(allEvents, 4, latestUploadByEvent);

  return {
    railEvents,
    railPics,
    stats: globalSnap.exists() ? globalSnap.data() : { totalPictures: picsSnap.size, totalEvents: evsSnap.size },
    friends,
    unreadAms
  };
}

export async function fetchHomeData({ currentUser, ageFrom = 18, ageTo = 55 }) {
  const startOfToday = Timestamp.fromDate(new Date(new Date().setHours(0, 0, 0, 0)));

  const [evsSnap, singlesSnap, topPicsSnap, agendaSnap, newestPicsSnap] = await Promise.all([
    getDocs(query(collection(db, 'events'), orderBy('eventDate', 'desc'), limit(80))),
    getDocs(query(collection(db, 'users'), where('isSingle', '==', true), orderBy('views7d', 'desc'), limit(30))),
    getDocs(query(collection(db, 'pictures'), where('hidden', '==', false), orderBy('views7d', 'desc'), limit(8))),
    getDocs(query(collection(db, 'agenda'), where('startAt', '>=', startOfToday), orderBy('startAt', 'asc'), limit(4))),
    getDocs(query(collection(db, 'pictures'), where('hidden', '==', false), orderBy('createdAt', 'desc'), limit(24)))
  ]);

  const newestPics = newestPicsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const latestUploadByEvent = new Map();
  for (const p of newestPics) {
    if (!p.eventId || latestUploadByEvent.has(p.eventId)) continue;
    const ms = p.createdAt?.toMillis ? p.createdAt.toMillis() : (p.createdAt?.seconds ? p.createdAt.seconds * 1000 : Date.now());
    latestUploadByEvent.set(p.eventId, ms);
  }

  // Feature the newest uploaded photo first on the main page (Another photo button still shuffles randomly)
  const sneakPhoto = newestPics.length > 0
    ? { ...newestPics[0], _isLatest: true }
    : await fetchRandomSneakPhoto();

  const rawEvents = evsSnap.docs.map((d) => ({
    id: d.id,
    ...d.data(),
    categoryLabel: CATEGORIES[d.data().categoryId] || 'Divers'
  }));

  // Ensure any recently uploaded throwback event (e.g. 2001/2003) outside the top 80 by eventDate is included
  const existingEvIds = new Set(rawEvents.map((ev) => ev.id));
  const missingRecentIds = Array.from(latestUploadByEvent.keys())
    .filter((evId) => !existingEvIds.has(evId))
    .slice(0, 4);
  if (missingRecentIds.length > 0) {
    const extraEvents = await Promise.all(missingRecentIds.map((evId) => fetchEventById(evId).catch(() => null)));
    for (const ev of extraEvents) {
      if (ev) rawEvents.push(ev);
    }
  }

  const { ordered: hybridTop5, upcomingEmpty } = buildHybridEvents(rawEvents, 5, latestUploadByEvent);
  let featuredUpcoming = null;
  let events = hybridTop5.slice(0, 4);

  // Cold-start fallback when 0 real photos exist yet: feature the soonest upcoming night on the left
  // and put the next 4 unique events in the 2x2 grid (zero duplicate tiles).
  if (!sneakPhoto) {
    featuredUpcoming = upcomingEmpty[0] || hybridTop5[0] || null;
    events = featuredUpcoming
      ? hybridTop5.filter((ev) => ev.id !== featuredUpcoming.id).slice(0, 4)
      : hybridTop5.slice(0, 4);
  }

  const singles = singlesSnap.docs
    .map((d) => ({ uid: d.id, ...d.data(), rollingViews: d.data().views7d || 0 }))
    .filter((u) => (u.age || 22) >= ageFrom && (u.age || 22) <= ageTo)
    .slice(0, 8);

  const topPics = topPicsSnap.docs.map((d) => ({
    id: d.id,
    ...d.data(),
    rollingViews: d.data().views7d || 0
  }));

  const goingSet = new Set(currentUser?.goingEventIds || []);
  const upcoming = agendaSnap.docs.map((d) => {
    const ag = d.data();
    return {
      id: d.id,
      ...ag,
      going: goingSet.has(d.id) || (ag.attendeePreview || []).some((a) => a.uid === currentUser?.uid)
    };
  });

  return { events, featuredUpcoming, singles, topPics, upcoming, sneakPhoto };
}

export async function fetchLocations() {
  const snap = await getDocs(query(collection(db, 'locations'), orderBy('name', 'asc')));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function fetchEvents(cat = 0, { onlyWithPictures = false, maxResults } = {}) {
  const maxFetch = maxResults || 250;
  const q =
    cat > 0
      ? query(collection(db, 'events'), where('categoryId', '==', Number(cat)), orderBy('eventDate', 'desc'), limit(maxFetch))
      : query(collection(db, 'events'), orderBy('eventDate', 'desc'), limit(maxFetch));
  const snap = await getDocs(q);
  const mapped = snap.docs.map((d) => ({
    id: d.id,
    ...d.data(),
    categoryLabel: CATEGORIES[d.data().categoryId] || 'Divers'
  }));
  return onlyWithPictures ? mapped.filter((ev) => Number(ev.pictureCount || 0) > 0) : mapped;
}

export async function fetchEventById(eventId) {
  if (!eventId) return null;
  const evSnap = await getDoc(doc(db, 'events', String(eventId)));
  if (!evSnap.exists()) return null;
  const evData = evSnap.data();
  return { id: evSnap.id, ...evData, categoryLabel: CATEGORIES[evData.categoryId] || 'Divers' };
}

export async function fetchEventDetail(eventId) {
  const [evSnap, picsSnap] = await Promise.all([
    getDoc(doc(db, 'events', String(eventId))),
    getDocs(
      query(
        collection(db, 'pictures'),
        where('eventId', '==', String(eventId)),
        where('hidden', '==', false),
        orderBy('createdAt', 'desc')
      )
    )
  ]);
  if (!evSnap.exists()) throw new Error('Event net fonnt.');
  const evData = evSnap.data();
  return {
    event: { id: evSnap.id, ...evData, categoryLabel: CATEGORIES[evData.categoryId] || 'Divers' },
    pictures: picsSnap.docs.map((d) => ({ id: d.id, ...d.data(), rollingViews: d.data().views7d || 0 })),
    contributors: evData.contributors || []
  };
}

export async function resolvePictureBySeq(seqNum) {
  const snap = await getDocs(
    query(
      collection(db, 'pictures'),
      where('hidden', '==', false),
      where('seq', '==', Number(seqNum)),
      limit(1)
    )
  );
  if (snap.empty) return null;
  return snap.docs[0].id;
}

export async function fetchPictureDetail(picId, currentUser) {
  let docSnap = await getDoc(doc(db, 'pictures', String(picId)));
  if (!docSnap.exists() && /^\d+$/.test(String(picId))) {
    const resolved = await resolvePictureBySeq(Number(picId));
    if (resolved) docSnap = await getDoc(doc(db, 'pictures', resolved));
  }
  if (!docSnap.exists() || docSnap.data().hidden) {
    throw new Error('Foto net fonnt oder gouf erausgeholl.');
  }

  const id = docSnap.id;
  const pic = { id, ...docSnap.data() };

  // Record rolling view asynchronously
  recordView('picture', id, currentUser);

  const [siblingsSnap, commentsSnap, visitorsSnap, albumSnap] = await Promise.all([
    getDocs(
      query(
        collection(db, 'pictures'),
        where('eventId', '==', pic.eventId),
        where('hidden', '==', false),
        orderBy('createdAt', 'desc')
      )
    ),
    getDocs(query(collection(db, 'pictures', id, 'comments'), orderBy('createdAt', 'desc'), limit(50))),
    getDocs(query(collection(db, 'pictures', id, 'visitors'), orderBy('visitedAt', 'desc'), limit(8))),
    currentUser ? getDoc(doc(db, 'users', currentUser.uid, 'album', id)) : Promise.resolve(null)
  ]);

  const siblings = siblingsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const siblingIds = siblings.map((s) => s.id);
  const idx = Math.max(0, siblingIds.indexOf(id));

  return {
    picture: {
      ...pic,
      categoryLabel: CATEGORIES[pic.categoryId] || 'Divers'
    },
    siblings,
    navigation: {
      index: idx + 1,
      total: siblingIds.length,
      prevId: siblingIds.length > 1 ? siblingIds[(idx - 1 + siblingIds.length) % siblingIds.length] : id,
      nextId: siblingIds.length > 1 ? siblingIds[(idx + 1) % siblingIds.length] : id
    },
    tags: pic.taggedUsers || [],
    isTagged: currentUser ? (pic.taggedUids || []).includes(currentUser.uid) : false,
    comments: commentsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    visitors: visitorsSnap.docs.map((d) => ({ uid: d.id, ...d.data() })),
    savedInAlbum: Boolean(albumSnap && albumSnap.exists())
  };
}

export async function fetchCharts({ tab = 'pictures', days = 7, ageFrom = 18, ageTo = 55 }) {
  const field = viewsFieldForDays(days);
  if (tab === 'pictures') {
    const snap = await getDocs(
      query(collection(db, 'pictures'), where('hidden', '==', false), orderBy(field, 'desc'), limit(24))
    );
    return { pictures: snap.docs.map((d) => ({ id: d.id, ...d.data(), rollingViews: d.data()[field] || 0 })), users: [] };
  }
  if (tab === 'top') {
    const snap = await getDocs(
      query(collection(db, 'pictures'), where('hidden', '==', false), orderBy('vibesTotal', 'desc'), limit(24))
    );
    return { pictures: snap.docs.map((d) => ({ id: d.id, ...d.data(), rollingViews: d.data()[field] || 0 })), users: [] };
  }
  if (tab === 'singles') {
    const snap = await getDocs(
      query(collection(db, 'users'), where('isSingle', '==', true), orderBy(field, 'desc'), limit(80))
    );
    const users = snap.docs
      .map((d) => ({ uid: d.id, ...d.data(), rollingViews: d.data()[field] || 0 }))
      .filter((u) => (u.age || 22) >= ageFrom && (u.age || 22) <= ageTo)
      .slice(0, 24);
    return { pictures: [], users };
  }
  const snap = await getDocs(query(collection(db, 'users'), orderBy(field, 'desc'), limit(80)));
  const users = snap.docs
    .map((d) => ({ uid: d.id, ...d.data(), rollingViews: d.data()[field] || 0 }))
    .filter((u) => (u.age || 22) >= ageFrom && (u.age || 22) <= ageTo)
    .slice(0, 24);
  return { pictures: [], users };
}

export async function fetchSingles({ sub = 'all', days = 7, ageFrom = 18, ageTo = 55, onlineUidSet }) {
  const field = viewsFieldForDays(days);
  let q;
  if (sub === 'f' || sub === 'm') {
    q = query(
      collection(db, 'users'),
      where('isSingle', '==', true),
      where('gender', '==', sub),
      orderBy(field, 'desc'),
      limit(80)
    );
  } else if (sub === 'going') {
    q = query(
      collection(db, 'users'),
      where('isSingle', '==', true),
      where('goingThisWeekend', '==', true),
      orderBy('views7d', 'desc'),
      limit(80)
    );
  } else {
    q = query(collection(db, 'users'), where('isSingle', '==', true), orderBy(field, 'desc'), limit(80));
  }

  const snap = await getDocs(q);
  let users = snap.docs
    .map((d) => ({ uid: d.id, ...d.data(), rollingViews: d.data()[field] || 0 }))
    .filter((u) => (u.age || 22) >= ageFrom && (u.age || 22) <= ageTo);

  if (sub === 'online' && onlineUidSet) {
    users = users.filter((u) => onlineUidSet.has(u.uid));
  }
  return users;
}

export async function fetchAgenda(currentUser) {
  const startOfToday = Timestamp.fromDate(new Date(new Date().setHours(0, 0, 0, 0)));
  const snap = await getDocs(
    query(collection(db, 'agenda'), where('startAt', '>=', startOfToday), orderBy('startAt', 'asc'), limit(25))
  );
  const goingSet = new Set(currentUser?.goingEventIds || []);
  return snap.docs.map((d) => {
    const ag = d.data();
    return {
      id: d.id,
      ...ag,
      going: goingSet.has(d.id) || (ag.attendeePreview || []).some((a) => a.uid === currentUser?.uid)
    };
  });
}

export async function toggleAgendaGoing(agendaId, currentUser) {
  if (!currentUser) throw new Error('Login néideg.');
  const agendaRef = doc(db, 'agenda', agendaId);
  const goingRef = doc(db, 'agenda', agendaId, 'going', currentUser.uid);
  const userRef = doc(db, 'users', currentUser.uid);

  const [agSnap, gSnap] = await Promise.all([getDoc(agendaRef), getDoc(goingRef)]);
  if (!agSnap.exists()) throw new Error('Event net fonnt.');
  const ag = agSnap.data();
  const isSingle = Boolean(currentUser.isSingle);

  const curPreview = Array.isArray(ag.attendeePreview) ? ag.attendeePreview : [];
  const isAlreadyCounted =
    (ag.attendeeCount || 0) > 0 &&
    ((currentUser.goingEventIds || []).includes(agendaId) || curPreview.some((a) => a.uid === currentUser.uid));

  if (gSnap.exists() && isAlreadyCounted) {
    await deleteDoc(goingRef);
    const nextPreview = curPreview.filter((a) => a.uid !== currentUser.uid);
    await updateDoc(agendaRef, {
      attendeeCount: (ag.attendeeCount || 1) - 1,
      singlesCount: Math.max(0, (ag.singlesCount || 0) - (isSingle ? 1 : 0)),
      attendeePreview: nextPreview
    });
    const nextIds = (currentUser.goingEventIds || []).filter((id) => id !== agendaId);
    const nextEv = nextIds.length > 0 && currentUser.nextEvent?.id !== agendaId ? currentUser.nextEvent : null;
    await updateDoc(userRef, {
      goingEventIds: arrayRemove(agendaId),
      goingThisWeekend: nextIds.length > 0,
      nextEvent: nextEv
    });
    return { going: false, goingEventIds: nextIds, nextEvent: nextEv };
  }

  const cleanUsername = getPublicName(currentUser).slice(0, 40) || 'Member';
  if (!gSnap.exists()) {
    await setDoc(goingRef, {
      uid: currentUser.uid,
      username: cleanUsername,
      avatarUrl: currentUser.avatarUrl || getDefaultAvatar(currentUser.gender, currentUser.uid),
      age: Math.max(18, Math.min(75, Number(currentUser.age) || 22)),
      isSingle,
      createdAt: serverTimestamp()
    });
  }

  // Match firestore.rules isValidAgendaPreviewAdd: exact keys ['uid', 'username', 'isSingle']
  // and keep existing preview intact if already at the 15-item cap.
  const alreadyInPreview = curPreview.some((a) => a.uid === currentUser.uid);
  const previewEntry = {
    uid: currentUser.uid,
    username: cleanUsername,
    isSingle
  };
  const nextPreview =
    alreadyInPreview || curPreview.length >= 15
      ? curPreview
      : [previewEntry, ...curPreview];

  await updateDoc(agendaRef, {
    attendeeCount: (ag.attendeeCount || 0) + 1,
    singlesCount: (ag.singlesCount || 0) + (isSingle ? 1 : 0),
    attendeePreview: nextPreview
  });

  const nextEv = {
    id: String(agendaId).slice(0, 128),
    title: String(ag.title || 'Event').slice(0, 160),
    where: String(ag.where || '').slice(0, 160),
    startAt: ag.startAt || serverTimestamp()
  };
  const nextIds = Array.from(new Set([...(currentUser.goingEventIds || []), agendaId]));
  await updateDoc(userRef, {
    goingEventIds: arrayUnion(agendaId),
    goingThisWeekend: true,
    nextEvent: nextEv,
    lastSeenAt: serverTimestamp()
  });
  return { going: true, goingEventIds: nextIds, nextEvent: nextEv };
}

// ============================================================================
// 6. PHOTO ACTIONS (UPLOAD TO STORAGE, TAG, ALBUM, TAKEDOWN, COMMENTS)
// ============================================================================
async function blobFromDataUrl(dataUrl) {
  const res = await fetch(dataUrl);
  return await res.blob();
}

export async function findOrCreateVenueNightEvent({
  locationId,
  customLocation,
  categoryId = 2,
  date,
  nightTitle = '',
  currentUser
}) {
  if (!currentUser) throw new Error('Login néideg fir Partyfotoen eropzelueden.');
  let locId = locationId;
  let locName = '';
  let locCat = Number(categoryId) || 2;

  if (customLocation?.trim()) {
    const cleanLoc = customLocation.trim().slice(0, 60);
    const existing = await getDocs(
      query(collection(db, 'locations'), where('nameLower', '==', cleanLoc.toLowerCase()), limit(1))
    );
    if (!existing.empty) {
      locId = existing.docs[0].id;
      locName = existing.docs[0].data().name;
      locCat = existing.docs[0].data().categoryId || locCat;
    } else {
      const ref = await addDoc(collection(db, 'locations'), {
        name: cleanLoc,
        nameLower: cleanLoc.toLowerCase(),
        categoryId: locCat,
        address: 'Lëtzebuerg'
      });
      locId = ref.id;
      locName = cleanLoc;
    }
  } else {
    const locSnap = await getDoc(doc(db, 'locations', String(locationId)));
    if (!locSnap.exists()) throw new Error('Wielt eng Venue oder gëff eng nei an.');
    const d = locSnap.data();
    locName = d.name;
    locCat = d.categoryId || locCat;
  }

  const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) ? String(date) : dayKey(0);
  const [yy, mm, dd] = dateStr.split('-');
  const displayDate = `${dd}.${mm}.${yy}`;
  const cleanTitle = String(nightTitle || '').trim().slice(0, 60);
  const safeLocSlug = String(locId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  const titleSlug = cleanTitle
    ? `_${cleanTitle
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 24)}`
    : '';

  const canonicalId = `ev_night_${safeLocSlug}_${dateStr}${titleSlug}`;
  const evRef = doc(db, 'events', canonicalId);
  const existingEv = await getDoc(evRef);
  if (existingEv.exists()) {
    return existingEv.id;
  }

  await setDoc(evRef, {
    name: cleanTitle || locName.slice(0, 60),
    title: cleanTitle ? `${cleanTitle} @ ${locName}` : `${locName} (${displayDate})`,
    locationId: locId,
    locationName: locName,
    categoryId: locCat,
    eventDate: Timestamp.fromDate(new Date(`${dateStr}T22:00:00`)),
    dateKey: dateStr,
    thumbUrl: '/assets/events/club-melusina.jpg',
    pictureCount: 0,
    contributorCount: 0,
    contributors: [],
    creatorUid: currentUser.uid,
    viewsTotal: 0,
    sourceUrl: '',
    sourceName: 'venue-night',
    createdAt: serverTimestamp()
  });

  // Keep global event counter in sync (best-effort)
  await updateDoc(doc(db, 'counters', 'global'), { totalEvents: increment(1) }).catch(() => {});
  return canonicalId;
}

export async function createEvent({ locationId, customLocation, categoryId = 1, name, date, currentUser }) {
  return findOrCreateVenueNightEvent({
    locationId,
    customLocation,
    categoryId,
    date,
    nightTitle: name,
    currentUser
  });
}

export const MAX_UPLOAD_PHOTOS = 100;

export async function uploadPartyPhotos({ eventId, photos, currentUser, onProgress }) {
  if (!currentUser) throw new Error('Login néideg fir Partyfotoen eropzelueden.');
  const evRef = doc(db, 'events', String(eventId));
  const evSnap = await getDoc(evRef);
  if (!evSnap.exists()) throw new Error('Event net fonnt.');
  const ev = evSnap.data();

  const batch = photos.slice(0, MAX_UPLOAD_PHOTOS);
  const total = batch.length;
  const createdIds = [];
  let currentContribs = Array.isArray(ev.contributors) ? [...ev.contributors] : [];
  let hasMe = currentContribs.some((c) => c.uid === currentUser.uid);

  for (let idx = 0; idx < total; idx++) {
    const item = batch[idx];
    const resolved = typeof item.getImageData === 'function' ? await item.getImageData() : item;
    const picDocRef = doc(collection(db, 'pictures'));
    const picId = picDocRef.id;

    // Upload full image + thumbnail directly to Cloud Storage
    const fullBlob = await blobFromDataUrl(resolved.dataUrl);
    const thumbBlob = resolved.thumbDataUrl ? await blobFromDataUrl(resolved.thumbDataUrl) : fullBlob;
    const fullExt = fullBlob.type === 'image/jpeg' ? 'jpg' : 'webp';
    const thumbExt = thumbBlob.type === 'image/jpeg' ? 'jpg' : 'webp';
    const fullPath = `events/${eventId}/${picId}.${fullExt}`;
    const thumbPath = `events/${eventId}/${picId}_thumb.${thumbExt}`;
    const fullMeta = {
      contentType: fullBlob.type || 'image/jpeg',
      cacheControl: 'public, max-age=31536000, immutable',
      customMetadata: { uploaderUid: currentUser.uid }
    };
    const thumbMeta = {
      contentType: thumbBlob.type || 'image/jpeg',
      cacheControl: 'public, max-age=31536000, immutable',
      customMetadata: { uploaderUid: currentUser.uid }
    };

    const [fullSnap, thumbSnap] = await Promise.all([
      uploadBytes(storageRef(storage, fullPath), fullBlob, fullMeta),
      uploadBytes(storageRef(storage, thumbPath), thumbBlob, thumbMeta)
    ]);
    const [imgUrl, thumbUrl] = await Promise.all([
      getDownloadURL(fullSnap.ref),
      getDownloadURL(thumbSnap.ref)
    ]);

    // Allocate numeric sequence ID atomically for // foto per id
    let seq = Date.now() % 100000;
    try {
      seq = await runTransaction(db, async (tx) => {
        const cRef = doc(db, 'counters', 'global');
        const cSnap = await tx.get(cRef);
        const nextSeq = (cSnap.exists() ? cSnap.data().pictureSeq || 0 : 0) + 1;
        tx.set(cRef, { pictureSeq: nextSeq, totalPictures: increment(1) }, { merge: true });
        return nextSeq;
      });
    } catch {
      // fallback seq if counter doc restricted
    }

    const cleanTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(item.time || '')) ? String(item.time) : '01:00';

    await setDoc(picDocRef, {
      seq,
      eventId: String(eventId),
      eventName: ev.name,
      eventDate: ev.eventDate,
      locationName: ev.locationName,
      categoryId: ev.categoryId || 1,
      uploaderUid: currentUser.uid,
      uploaderName: getPublicName(currentUser),
      uploaderAvatar: currentUser.avatarUrl || getDefaultAvatar(currentUser.gender, currentUser.uid),
      imgUrl,
      thumbUrl,
      storagePath: fullPath,
      caption: String(item.caption || '').trim().slice(0, 220),
      takenTime: cleanTime,
      hidden: false,
      randomKey: Math.random(),
      views3d: 0,
      views7d: 0,
      views14d: 0,
      viewsTotal: 0,
      likesTop: 0,
      likesCool: 0,
      likesLove: 0,
      vibesTotal: 0,
      taggedUids: [],
      taggedUsers: [],
      createdAt: serverTimestamp()
    });

    // Update event aggregates strictly by +1 per uploaded photo (matches hardened firestore.rules)
    const evPatch = {
      pictureCount: increment(1),
      thumbUrl
    };
    if (!hasMe && currentContribs.length < 10) {
      const nextContribs = [
        ...currentContribs,
        { uid: currentUser.uid, username: getPublicName(currentUser), avatarUrl: currentUser.avatarUrl || '' }
      ];
      evPatch.contributors = nextContribs;
      evPatch.contributorCount = nextContribs.length;
      currentContribs = nextContribs;
      hasMe = true;
    }
    await updateDoc(evRef, evPatch);

    createdIds.push(picId);
    if (typeof onProgress === 'function') {
      onProgress(createdIds.length, total);
    }
  }

  return { count: createdIds.length, ids: createdIds };
}

export async function togglePictureTag(picId, currentUser) {
  if (!currentUser) throw new Error('Login néideg.');
  const picRef = doc(db, 'pictures', String(picId));
  const snap = await getDoc(picRef);
  if (!snap.exists()) throw new Error('Foto net fonnt.');
  const pic = snap.data();
  const isTagged = (pic.taggedUids || []).includes(currentUser.uid);

  if (isTagged) {
    const nextUsers = (pic.taggedUsers || []).filter((t) => t.uid !== currentUser.uid);
    await updateDoc(picRef, {
      taggedUids: arrayRemove(currentUser.uid),
      taggedUsers: nextUsers
    });
    return { tagged: false };
  }

  const chip = {
    uid: currentUser.uid,
    username: getPublicName(currentUser),
    avatarUrl: currentUser.avatarUrl || '/assets/avatars/avatar-1.jpg'
  };
  const nextUsers = [chip, ...(pic.taggedUsers || []).filter((t) => t.uid !== currentUser.uid)];
  await updateDoc(picRef, {
    taggedUids: arrayUnion(currentUser.uid),
    taggedUsers: nextUsers
  });

  await pushNotification({
    recipientUid: pic.uploaderUid,
    actor: currentUser,
    type: 'tag',
    targetType: 'picture',
    targetId: picId,
    message: 'huet sech op denger Partyfoto getaggt ("Dat sinn ech!").'
  });
  return { tagged: true };
}

export async function togglePictureAlbum(pic, currentUser) {
  if (!currentUser) throw new Error('Login néideg.');
  const albumRef = doc(db, 'users', currentUser.uid, 'album', pic.id);
  const snap = await getDoc(albumRef);
  if (snap.exists()) {
    await deleteDoc(albumRef);
    return { saved: false };
  }
  await setDoc(albumRef, {
    picId: pic.id,
    eventId: pic.eventId,
    eventName: pic.eventName,
    thumbUrl: pic.thumbUrl || pic.imgUrl,
    savedAt: serverTimestamp()
  });
  return { saved: true };
}

export async function flagPictureTakedown(picId, reason, currentUser) {
  if (!currentUser) throw new Error('Login néideg.');
  const picRef = doc(db, 'pictures', String(picId));
  const snap = await getDoc(picRef);
  if (!snap.exists()) throw new Error('Foto net fonnt.');
  const pic = snap.data();

  await addDoc(collection(db, 'pictures', String(picId), 'flags'), {
    reporterUid: currentUser.uid,
    reason: String(reason || 'Privatsphär').slice(0, 200),
    createdAt: serverTimestamp()
  });
  await updateDoc(picRef, { hidden: true });
  return { hidden: true, eventId: pic.eventId };
}

export async function reactToPicture({ pictureId, vibe = 'top', currentUser }) {
  if (!currentUser) throw new Error('Login néideg fir ze liken.');
  if (!['top', 'cool', 'love'].includes(vibe)) throw new Error('Ongülteg Reaktioun.');
  const vibeLabel = vibe === 'top' ? '🔥 Top' : vibe === 'cool' ? '😎 Cool' : '❤️ Léif';

  const picRef = doc(db, 'pictures', String(pictureId));
  const picSnap = await getDoc(picRef);
  if (!picSnap.exists()) throw new Error('Foto net fonnt.');
  const pic = picSnap.data();

  const likeField = vibe === 'top' ? 'likesTop' : vibe === 'cool' ? 'likesCool' : 'likesLove';
  await updateDoc(picRef, {
    [likeField]: increment(1),
    vibesTotal: increment(1)
  });

  const recipients = new Set([...(pic.uploaderUid ? [pic.uploaderUid] : []), ...(pic.taggedUids || [])]);
  for (const rUid of recipients) {
    await pushNotification({
      recipientUid: rUid,
      actor: currentUser,
      type: 'vibe_pic',
      targetType: 'picture',
      targetId: String(pictureId),
      message: `huet deng Partyfoto mat ${vibeLabel} geliked!`
    });
  }
  return { vibe };
}

export async function postPictureComment({ pictureId, comment, currentUser }) {
  if (!currentUser) throw new Error('Login néideg.');
  const clean = String(comment || '').trim().slice(0, 400);
  if (!clean) throw new Error('Schreif e kuerze Kommentar.');

  const picRef = doc(db, 'pictures', String(pictureId));
  const picSnap = await getDoc(picRef);
  if (!picSnap.exists()) throw new Error('Foto net fonnt.');
  const pic = picSnap.data();

  await addDoc(collection(db, 'pictures', String(pictureId), 'comments'), {
    authorUid: currentUser.uid,
    authorName: getPublicName(currentUser),
    authorAvatar: currentUser.avatarUrl || '/assets/avatars/avatar-1.jpg',
    vibe: '',
    comment: clean,
    createdAt: serverTimestamp()
  });

  const recipients = new Set([...(pic.uploaderUid ? [pic.uploaderUid] : []), ...(pic.taggedUids || [])]);
  for (const rUid of recipients) {
    await pushNotification({
      recipientUid: rUid,
      actor: currentUser,
      type: 'vibe_pic',
      targetType: 'picture',
      targetId: String(pictureId),
      message: `huet deng Partyfoto kommentéiert: "${clean.slice(0, 70)}"`
    });
  }
}

export async function reactToProfile({ targetUid, vibe = 'top', currentUser }) {
  if (!currentUser) throw new Error('Login néideg fir ze liken.');
  if (currentUser.uid === String(targetUid)) throw new Error('Du kanns dengem eegene Profil keng Reaktioun ginn.');
  if (!['top', 'cool', 'love'].includes(vibe)) throw new Error('Ongülteg Reaktioun.');
  const vibeLabel = vibe === 'top' ? '🔥 Top' : vibe === 'cool' ? '😎 Cool' : '❤️ Léif';

  const [, , , reverseFanSnap] = await Promise.all([
    addDoc(collection(db, 'users', String(targetUid), 'props'), {
      authorUid: currentUser.uid,
      authorName: getPublicName(currentUser),
      authorAvatar: currentUser.avatarUrl || '/assets/avatars/avatar-1.jpg',
      vibe,
      comment: '',
      createdAt: serverTimestamp()
    }),
    updateDoc(doc(db, 'users', String(targetUid)), {
      propsCount: increment(1)
    }),
    setDoc(doc(db, 'users', String(targetUid), 'fans', currentUser.uid), {
      visitorUid: currentUser.uid,
      username: getPublicName(currentUser),
      avatarUrl: currentUser.avatarUrl || '/assets/avatars/avatar-1.jpg',
      age: currentUser.age || 22,
      gender: currentUser.gender || '-',
      isSingle: Boolean(currentUser.isSingle),
      visitedAt: serverTimestamp()
    }),
    getDoc(doc(db, 'users', currentUser.uid, 'fans', String(targetUid))).catch(() => null)
  ]);

  const isMutual = Boolean(reverseFanSnap?.exists());

  await pushNotification({
    recipientUid: String(targetUid),
    actor: currentUser,
    type: isMutual ? 'mutual_vibe' : 'vibe_user',
    targetType: 'user',
    targetId: isMutual ? currentUser.uid : String(targetUid),
    message: isMutual
      ? `Mutual Vibe! Dir hutt iech géigesäiteg geliked (${vibeLabel})!`
      : `huet dengem Profil ${vibeLabel} ginn an ass elo an denger Fans-Lëscht!`
  });

  return { vibe, isMutual };
}

export async function postVibeComment({ targetType, targetId, vibe = 'top', comment, currentUser }) {
  if (!currentUser) throw new Error('Login néideg.');
  const clean = String(comment || '').trim().slice(0, 200);
  if (!clean) throw new Error('Schreif e kuerze Kommentar.');
  const vibeLabel = vibe === 'top' ? '🔥 Top' : vibe === 'cool' ? '😎 Cool' : '❤️ Léif';

  if (targetType === 'picture') {
    await postPictureComment({ pictureId: targetId, comment: clean, currentUser });
  } else {
    await addDoc(collection(db, 'users', String(targetId), 'props'), {
      authorUid: currentUser.uid,
      authorName: getPublicName(currentUser),
      authorAvatar: currentUser.avatarUrl || '/assets/avatars/avatar-1.jpg',
      vibe,
      comment: clean,
      createdAt: serverTimestamp()
    });
    await updateDoc(doc(db, 'users', String(targetId)), {
      propsCount: increment(1)
    });
    await pushNotification({
      recipientUid: String(targetId),
      actor: currentUser,
      type: 'vibe_user',
      targetType: 'user',
      targetId: String(targetId),
      message: `huet dengem Profil ${vibeLabel} Props ginn: "${clean.slice(0, 70)}"`
    });
  }
}

// ============================================================================
// 7. SUSPECT PROFILE, GUESTBOOK, FRIENDSHIPS, AMS & SETTINGS
// ============================================================================
export async function fetchSuspectProfile(targetUid, currentUser) {
  const userSnap = await getDoc(doc(db, 'users', String(targetUid)));
  if (!userSnap.exists()) throw new Error('Bewunner net fonnt.');
  const user = { uid: userSnap.id, ...userSnap.data() };

  recordView('user', user.uid, currentUser);

  const [friendsSnap, fansSnap, propsSnap, gbSnap, uploadedSnap, taggedSnap, albumSnap, relSnap] = await Promise.all([
    getDocs(query(collection(db, 'friendships'), where('users', 'array-contains', user.uid), where('status', '==', 'friend'))),
    getDocs(query(collection(db, 'users', user.uid, 'fans'), orderBy('visitedAt', 'desc'), limit(40))),
    getDocs(query(collection(db, 'users', user.uid, 'props'), orderBy('createdAt', 'desc'), limit(200))),
    getDocs(query(collection(db, 'users', user.uid, 'guestbook'), orderBy('createdAt', 'desc'), limit(30))),
    getDocs(query(collection(db, 'pictures'), where('uploaderUid', '==', user.uid), where('hidden', '==', false), orderBy('createdAt', 'desc'), limit(12))),
    getDocs(query(collection(db, 'pictures'), where('taggedUids', 'array-contains', user.uid), where('hidden', '==', false), orderBy('createdAt', 'desc'), limit(12))),
    getDocs(query(collection(db, 'users', user.uid, 'album'), orderBy('savedAt', 'desc'), limit(12))),
    currentUser && currentUser.uid !== user.uid
      ? getDoc(doc(db, 'friendships', pairIdFor(currentUser.uid, user.uid)))
      : Promise.resolve(null)
  ]);

  const friends = friendsSnap.docs
    .map((d) => {
      const data = d.data();
      const otherUid = (data.users || []).find((u) => u !== user.uid);
      const p = data.profiles?.[otherUid] || {};
      return otherUid ? { uid: otherUid, username: p.username || 'Member', avatarUrl: p.avatarUrl || '', age: p.age || 22 } : null;
    })
    .filter(Boolean);

  // Merge uploaded, tagged, and saved album photos cleanly without duplicates
  const photoMap = new Map();
  taggedSnap.docs.forEach((d) => photoMap.set(d.id, { id: d.id, ...d.data(), badge: 'Getaggt' }));
  uploadedSnap.docs.forEach((d) => {
    if (!photoMap.has(d.id)) photoMap.set(d.id, { id: d.id, ...d.data(), badge: 'Eropgelueden' });
  });
  albumSnap.docs.forEach((d) => {
    const a = d.data();
    if (!photoMap.has(a.picId)) {
      photoMap.set(a.picId, { id: a.picId, eventName: a.eventName, thumbUrl: a.thumbUrl, imgUrl: a.thumbUrl, badge: 'Album' });
    }
  });

  // Load upcoming agenda events user is going to
  const goingEvents = [];
  for (const agId of (user.goingEventIds || []).slice(0, 6)) {
    const agSnap = await getDoc(doc(db, 'agenda', agId));
    if (agSnap.exists()) goingEvents.push({ id: agSnap.id, ...agSnap.data() });
  }

  let friendStatus = 'none';
  if (relSnap && relSnap.exists()) {
    const r = relSnap.data();
    if (r.status === 'friend') friendStatus = 'friend';
    else friendStatus = r.requesterUid === currentUser.uid ? 'outgoing' : 'incoming';
  }

  const allProps = propsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const reactionCounts = { top: 0, cool: 0, love: 0 };
  const myReactions = {};
  const reactionsByUid = new Map();

  for (const p of allProps) {
    if (p.vibe === 'top' || p.vibe === 'cool' || p.vibe === 'love') {
      reactionCounts[p.vibe] += 1;
      if (currentUser && p.authorUid === currentUser.uid) {
        myReactions[p.vibe] = true;
      }
      if (p.authorUid) {
        const set = reactionsByUid.get(p.authorUid) || new Set();
        set.add(p.vibe);
        reactionsByUid.set(p.authorUid, set);
      }
    }
  }

  // Merge Fans (visitors + anyone who reacted to the profile), putting reactors first with their reaction badges
  const fanMap = new Map();
  fansSnap.docs.forEach((d) => {
    const f = { uid: d.id, ...d.data() };
    const rSet = reactionsByUid.get(f.uid);
    fanMap.set(f.uid, { ...f, reactions: rSet ? Array.from(rSet) : [] });
  });
  for (const p of allProps) {
    if (p.authorUid && !fanMap.has(p.authorUid)) {
      const rSet = reactionsByUid.get(p.authorUid);
      fanMap.set(p.authorUid, {
        uid: p.authorUid,
        username: p.authorName || 'Member',
        avatarUrl: p.authorAvatar || '/assets/avatars/avatar-1.jpg',
        age: 22,
        gender: '-',
        isSingle: false,
        reactions: rSet ? Array.from(rSet) : []
      });
    }
  }
  const mergedFans = Array.from(fanMap.values()).sort((a, b) => {
    const aHas = (a.reactions?.length || 0) > 0 ? 0 : 1;
    const bHas = (b.reactions?.length || 0) > 0 ? 0 : 1;
    return aHas - bHas;
  });

  const textProps = allProps.filter((p) => String(p.comment || '').trim().length > 0);

  return {
    user,
    friends,
    fans: mergedFans,
    comments: textProps,
    reactionCounts,
    myReactions,
    guestbook: gbSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    partyPhotos: Array.from(photoMap.values()),
    goingEvents,
    friendStatus
  };
}

export async function postGuestbookEntry(targetUid, text, currentUser) {
  if (!currentUser) throw new Error('Login néideg.');
  const clean = String(text || '').trim().slice(0, 400);
  if (!clean) throw new Error('Schreif eppes.');
  await addDoc(collection(db, 'users', String(targetUid), 'guestbook'), {
    authorUid: currentUser.uid,
    authorName: getPublicName(currentUser),
    authorAvatar: currentUser.avatarUrl || '/assets/avatars/avatar-1.jpg',
    comment: clean,
    answer: '',
    answeredAt: null,
    createdAt: serverTimestamp()
  });
  await pushNotification({
    recipientUid: String(targetUid),
    actor: currentUser,
    type: 'guestbook',
    targetType: 'user',
    targetId: String(targetUid),
    message: `huet an däin Guestbook geschriwwen: "${clean.slice(0, 70)}"`
  });
}

export async function answerGuestbookEntry(ownerUid, entryId, authorUid, answerText, currentUser) {
  if (!currentUser || currentUser.uid !== ownerUid) throw new Error('Net autoriséiert.');
  const clean = String(answerText || '').trim().slice(0, 400);
  await updateDoc(doc(db, 'users', ownerUid, 'guestbook', entryId), {
    answer: clean,
    answeredAt: serverTimestamp()
  });
  await pushNotification({
    recipientUid: authorUid,
    actor: currentUser,
    type: 'guestbook',
    targetType: 'user',
    targetId: ownerUid,
    message: `huet op däi Guestbook-Antrag geäntwert: "${clean.slice(0, 70)}"`
  });
}

export function subscribeMyFriendships(uid, callback) {
  if (!uid) return () => {};
  const q = query(collection(db, 'friendships'), where('users', 'array-contains', uid));
  return onSnapshot(
    q,
    (snap) => {
      const statusByUid = {};
      const friends = [];
      let incomingCount = 0;
      snap.docs.forEach((d) => {
        const data = d.data();
        const otherUid = (data.users || []).find((u) => u !== uid);
        if (!otherUid) return;
        if (data.status === 'friend') {
          statusByUid[otherUid] = 'friend';
          const p = data.profiles?.[otherUid] || {};
          friends.push({
            uid: otherUid,
            username: p.username || 'Member',
            avatarUrl: p.avatarUrl || '',
            age: p.age || 22
          });
        } else if (data.status === 'pending') {
          const isIncoming = data.recipientUid === uid;
          statusByUid[otherUid] = isIncoming ? 'incoming' : 'outgoing';
          if (isIncoming) incomingCount += 1;
        }
      });
      callback({ statusByUid, friends, incomingCount });
    },
    (err) => {
      console.warn('Friendships subscription warning:', err.message);
    }
  );
}

export async function fetchMyFriendsPage(uid) {
  if (!uid) return { friends: [], incoming: [], outgoing: [] };
  const snap = await getDocs(query(collection(db, 'friendships'), where('users', 'array-contains', uid)));
  const rows = snap.docs
    .map((d) => {
      const data = d.data();
      const otherUid = (data.users || []).find((u) => u !== uid);
      if (!otherUid) return null;
      const fallback = data.profiles?.[otherUid] || {};
      return {
        otherUid,
        status: data.status,
        isIncoming: data.status === 'pending' && data.recipientUid === uid,
        fallback
      };
    })
    .filter(Boolean);

  const userSnaps = await Promise.all(
    rows.map((r) => getDoc(doc(db, 'users', r.otherUid)).catch(() => null))
  );

  const friends = [];
  const incoming = [];
  const outgoing = [];

  rows.forEach((r, idx) => {
    const uSnap = userSnaps[idx];
    const profile = uSnap?.exists()
      ? { uid: uSnap.id, ...uSnap.data() }
      : {
          uid: r.otherUid,
          username: r.fallback.username || 'Member',
          displayName: r.fallback.username || 'Member',
          avatarUrl: r.fallback.avatarUrl || '/assets/avatars/avatar-1.jpg',
          age: r.fallback.age || 22,
          gender: '-',
          homeTown: 'Lëtzebuerg',
          isSingle: false
        };

    if (r.status === 'friend') friends.push(profile);
    else if (r.isIncoming) incoming.push(profile);
    else outgoing.push(profile);
  });

  return { friends, incoming, outgoing };
}

export async function updateFriendship(targetUser, action, currentUser) {
  if (!currentUser) throw new Error('Login néideg.');
  const pid = pairIdFor(currentUser.uid, targetUser.uid);
  const fRef = doc(db, 'friendships', pid);

  if (action === 'remove') {
    await deleteDoc(fRef);
    return 'none';
  }

  const snap = await getDoc(fRef);
  if (snap.exists()) {
    const r = snap.data();
    if (r.status === 'pending' && r.recipientUid === currentUser.uid) {
      await updateDoc(fRef, { status: 'friend', updatedAt: serverTimestamp() });
      await pushNotification({
        recipientUid: r.requesterUid,
        actor: currentUser,
        type: 'friend_accept',
        targetType: 'user',
        targetId: currentUser.uid,
        message: 'huet deng Frëndschaftsufro ugeholl!'
      });
      return 'friend';
    }
    return r.status === 'friend' ? 'friend' : 'outgoing';
  }

  await setDoc(fRef, {
    users: [currentUser.uid, targetUser.uid].sort(),
    requesterUid: currentUser.uid,
    recipientUid: targetUser.uid,
    status: 'pending',
    profiles: {
      [currentUser.uid]: {
        username: getPublicName(currentUser),
        avatarUrl: currentUser.avatarUrl || '/assets/avatars/avatar-1.jpg',
        age: currentUser.age || 22
      },
      [targetUser.uid]: {
        username: getPublicName(targetUser),
        avatarUrl: targetUser.avatarUrl || '/assets/avatars/avatar-1.jpg',
        age: targetUser.age || 22
      }
    },
    updatedAt: serverTimestamp()
  });

  await pushNotification({
    recipientUid: targetUser.uid,
    actor: currentUser,
    type: 'friend_req',
    targetType: 'user',
    targetId: currentUser.uid,
    message: 'wëll däin alex.lu Frënd ginn.'
  });
  return 'outgoing';
}

export async function fetchAllUsersBrief() {
  const snap = await getDocs(query(collection(db, 'users'), orderBy('username', 'asc'), limit(100)));
  return snap.docs.map((d) => ({ uid: d.id, ...d.data() }));
}

export async function fetchAmsBox(uid, box = 'inbox') {
  if (!uid) return [];
  let q;
  if (box === 'sent') {
    q = query(
      collection(db, 'ams'),
      where('senderUid', '==', uid),
      where('deletedBySender', '==', false),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
  } else {
    q = query(
      collection(db, 'ams'),
      where('recipientUid', '==', uid),
      where('archived', '==', box === 'archive'),
      where('deletedByRecipient', '==', false),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
  }
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const m = d.data();
    const isSent = box === 'sent';
    return {
      id: d.id,
      ...m,
      peerUid: isSent ? m.recipientUid : m.senderUid,
      peerName: isSent ? m.recipientName : m.senderName,
      peerAvatar: isSent ? m.recipientAvatar : m.senderAvatar
    };
  });
}

export function subscribeAmsThreads(uid, callback) {
  if (!uid) {
    callback([]);
    return () => {};
  }

  let receivedDocs = [];
  let sentDocs = [];

  const emit = () => {
    const byId = new Map();
    for (const d of receivedDocs) {
      byId.set(d.id, { id: d.id, ...d.data() });
    }
    for (const d of sentDocs) {
      if (!byId.has(d.id)) {
        byId.set(d.id, { id: d.id, ...d.data() });
      }
    }

    const threadMap = new Map();
    for (const m of byId.values()) {
      const isMine = m.senderUid === uid;
      if (isMine && m.deletedBySender) continue;
      if (!isMine && m.deletedByRecipient) continue;

      const peerUid = isMine ? m.recipientUid : m.senderUid;
      if (!peerUid) continue;
      const peerName = isMine ? m.recipientName : m.senderName;
      const peerAvatar = isMine ? m.recipientAvatar : m.senderAvatar;
      const createdMs = m.createdAt?.toMillis
        ? m.createdAt.toMillis()
        : m.createdAt?.seconds
          ? m.createdAt.seconds * 1000
          : Date.now();

      const item = {
        ...m,
        isMine,
        peerUid,
        peerName: peerName || 'Member',
        peerAvatar: peerAvatar || '',
        createdMs
      };

      let thread = threadMap.get(peerUid);
      if (!thread) {
        thread = {
          peerUid,
          peerName: item.peerName,
          peerAvatar: item.peerAvatar,
          messages: [],
          unreadCount: 0,
          lastMessage: null,
          lastAt: 0
        };
        threadMap.set(peerUid, thread);
      }
      thread.messages.push(item);
      if (!isMine && !m.read) {
        thread.unreadCount += 1;
      }
      if (createdMs >= thread.lastAt) {
        thread.lastAt = createdMs;
        thread.lastMessage = item;
        if (item.peerName) thread.peerName = item.peerName;
        if (item.peerAvatar) thread.peerAvatar = item.peerAvatar;
      }
    }

    const threads = Array.from(threadMap.values()).map((th) => {
      th.messages.sort((a, b) => a.createdMs - b.createdMs);
      return th;
    });
    threads.sort((a, b) => b.lastAt - a.lastAt);
    callback(threads);
  };

  const qReceived = query(
    collection(db, 'ams'),
    where('recipientUid', '==', uid),
    where('archived', '==', false),
    where('deletedByRecipient', '==', false),
    orderBy('createdAt', 'desc'),
    limit(150)
  );
  const qSent = query(
    collection(db, 'ams'),
    where('senderUid', '==', uid),
    where('deletedBySender', '==', false),
    orderBy('createdAt', 'desc'),
    limit(150)
  );

  const unsubReceived = onSnapshot(
    qReceived,
    (snap) => {
      receivedDocs = snap.docs;
      emit();
    },
    (err) => console.error('AMS received listener error:', err)
  );
  const unsubSent = onSnapshot(
    qSent,
    (snap) => {
      sentDocs = snap.docs;
      emit();
    },
    (err) => console.error('AMS sent listener error:', err)
  );

  return () => {
    unsubReceived();
    unsubSent();
  };
}

export async function markAmsThreadRead(messages = [], myUid = '') {
  const unread = messages.filter((m) => !m.isMine && m.recipientUid === myUid && !m.read);
  if (unread.length === 0) return 0;
  await Promise.all(
    unread.map((m) => updateDoc(doc(db, 'ams', m.id), { read: true }).catch(() => {}))
  );
  return unread.length;
}

export async function deleteAmsThread(messages = [], myUid = '') {
  if (!messages.length || !myUid) return;
  await Promise.all(
    messages.map((m) => {
      const patch = m.senderUid === myUid ? { deletedBySender: true } : { deletedByRecipient: true };
      return updateDoc(doc(db, 'ams', m.id), patch).catch(() => {});
    })
  );
}

export async function sendAmsMessage({ recipient, subject = '', message, attachment = null, currentUser }) {
  if (!currentUser) throw new Error('Login néideg.');
  if (!recipient?.uid || recipient.uid === currentUser.uid) throw new Error('Wielt een aneren Empfänger.');
  const cleanMsg = String(message || '').trim().slice(0, 2000);
  if (!cleanMsg) throw new Error('Schreif eng Noricht.');
  const autoSubj = cleanMsg.replace(/\s+/g, ' ').slice(0, 80) || 'AMS';
  const subj = String(subject || '').trim().slice(0, 120) || autoSubj;

  const ref = await addDoc(collection(db, 'ams'), {
    senderUid: currentUser.uid,
    senderName: getPublicName(currentUser),
    senderAvatar: currentUser.avatarUrl || getDefaultAvatar(currentUser.gender, currentUser.uid),
    recipientUid: recipient.uid,
    recipientName: getPublicName(recipient),
    recipientAvatar: recipient.avatarUrl || getDefaultAvatar(recipient.gender, recipient.uid),
    subject: subj,
    message: cleanMsg,
    attachment,
    read: false,
    archived: false,
    deletedBySender: false,
    deletedByRecipient: false,
    createdAt: serverTimestamp()
  });

  await pushNotification({
    recipientUid: recipient.uid,
    actor: currentUser,
    type: 'ams',
    targetType: 'ams',
    targetId: ref.id,
    message: `huet dir eng AMS geschéckt: "${cleanMsg.slice(0, 70)}"`
  });
}

export async function updateAmsMessage(msgId, patch) {
  await updateDoc(doc(db, 'ams', msgId), patch);
}

export async function deleteAmsMessage(msgId, box) {
  await updateDoc(doc(db, 'ams', msgId), box === 'sent' ? { deletedBySender: true } : { deletedByRecipient: true });
}

export async function updateMyProfile(currentUser, form) {
  if (!currentUser) throw new Error('Login néideg.');
  const nextGender = ['m', 'f', '-'].includes(form.gender) ? form.gender : currentUser.gender || '-';
  let avatarUrl = resolveAvatarUrl(currentUser.avatarUrl, nextGender, currentUser.uid);
  let avatarChanged = false;

  if (form.avatarDataUrl && String(form.avatarDataUrl).startsWith('data:image/')) {
    const blob = await blobFromDataUrl(form.avatarDataUrl);
    // Always overwrite the single canonical avatar file (no orphaned old avatars!)
    const avRef = storageRef(storage, `avatars/${currentUser.uid}/current.webp`);
    const snap = await uploadBytes(avRef, blob, {
      contentType: blob.type || 'image/webp',
      cacheControl: 'public, max-age=3600'
    });
    const baseUrl = await getDownloadURL(snap.ref);
    const sep = baseUrl.includes('?') ? '&' : '?';
    avatarUrl = `${baseUrl}${sep}v=${Date.now()}`;
    avatarChanged = true;
  } else if (isDefaultAvatarUrl(currentUser.avatarUrl)) {
    const matchedDefault = resolveAvatarUrl(currentUser.avatarUrl, nextGender, currentUser.uid);
    if (matchedDefault !== currentUser.avatarUrl) {
      avatarUrl = matchedDefault;
      avatarChanged = true;
    }
  }

  if (avatarChanged) {
    // Publish canonical avatar pointer to RTDB so every old Shoutbox/Comment/Guestbook/AMS updates live!
    await rtdbSet(rtdbRef(rtdb, `avatars/${currentUser.uid}`), avatarUrl).catch(() => {});
  }

  // Whenever Name is saved in onboarding OR settings, sync username handle cleanly if valid & free
  let nextUsername = currentUser.username;
  let nextUsernameLower = (currentUser.usernameLower || currentUser.username || '').toLowerCase();
  const cleanName = String(form.displayName || '').trim().slice(0, 60);
  if (cleanName.length >= 2) {
    const candidate = cleanName
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9._-]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 28);
    if (candidate.length >= 2 && candidate !== nextUsernameLower) {
      try {
        let chosen = candidate;
        let suffix = 1;
        let alreadyExistsForMe = false;
        while (true) {
          const snap = await getDoc(doc(db, 'usernames', chosen));
          if (!snap.exists()) {
            alreadyExistsForMe = false;
            break;
          }
          if (snap.data()?.uid === currentUser.uid) {
            alreadyExistsForMe = true;
            break;
          }
          chosen = `${candidate.slice(0, 24)}_${suffix++}`;
        }
        if (chosen !== nextUsernameLower) {
          // Only create the lock doc if it doesn't already exist (rules disallow update on /usernames)
          if (!alreadyExistsForMe) {
            await setDoc(doc(db, 'usernames', chosen), { uid: currentUser.uid, createdAt: serverTimestamp() });
          }
          if (nextUsernameLower) {
            await deleteDoc(doc(db, 'usernames', nextUsernameLower)).catch(() => {});
          }
          nextUsername = chosen;
          nextUsernameLower = chosen;
        }
      } catch {
        // Keep existing username handle if lock sync cannot complete
      }
    }
    // Publish canonical display name to RTDB so every existing Shoutbox/Comment/Guestbook updates live!
    await rtdbSet(rtdbRef(rtdb, `names/${currentUser.uid}`), cleanName).catch(() => {});
  }

  const update = {
    username: nextUsername,
    usernameLower: nextUsernameLower,
    displayName: cleanName,
    profession: String(form.profession ?? currentUser.profession ?? '').slice(0, 80),
    age: Math.max(18, Math.min(75, parseInt(form.age, 10) || currentUser.age || 22)),
    homeTown: String(form.homeTown ?? currentUser.homeTown ?? 'Stadt').slice(0, 50),
    gender: nextGender,
    isSingle: Boolean(form.isSingle),
    bio: String(form.bio ?? currentUser.bio ?? '').slice(0, 500),
    avatarUrl,
    lastSeenAt: serverTimestamp()
  };

  await updateDoc(doc(db, 'users', currentUser.uid), update);
  return { ...currentUser, ...update };
}

export async function deleteMyAccount() {
  const fbUser = auth.currentUser;
  if (!fbUser) throw new Error('Login néideg.');
  const idToken = await fbUser.getIdToken(true);
  const endpoint = `https://europe-west1-${firebaseConfig.projectId}.cloudfunctions.net/deleteMyAccount`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`
    }
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.ok) {
    throw new Error(json.error || 'Account konnt net geläscht ginn.');
  }
  try {
    localStorage.removeItem('alex_lu_waitlist_ticket_v1');
    localStorage.removeItem('alex_lu_magic_email');
  } catch {
    // ignore storage limits
  }
  await signOut(auth).catch(() => {});
  return { ok: true };
}

// ============================================================================
// ADMIN & MODERATION API CLIENT (Authenticated via Firebase ID Token)
// ============================================================================
async function callAdminApi(action, payload = {}) {
  const fbUser = auth.currentUser;
  if (!fbUser) throw new Error('Login néideg.');
  const idToken = await fbUser.getIdToken();
  const endpoint = `https://europe-west1-${firebaseConfig.projectId}.cloudfunctions.net/adminApi`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`
    },
    body: JSON.stringify({ action, ...payload })
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.ok) {
    throw new Error(json.error || 'Admin API Error');
  }
  return json;
}

export async function fetchMyStaffRole() {
  if (!auth.currentUser) {
    return { role: null, isOwner: false, isAdmin: false, isModerator: false, isWhitelisted: false };
  }
  try {
    return await callAdminApi('me');
  } catch {
    return { role: null, isOwner: false, isAdmin: false, isModerator: false, isWhitelisted: false };
  }
}

export function fetchAdminDashboard() {
  return callAdminApi('dashboard');
}

export function modRestorePicture(picId) {
  return callAdminApi('restorePicture', { picId });
}

export function modDeletePicture(picId) {
  return callAdminApi('deletePicture', { picId });
}

export function modDeletePictureComment(picId, commentId) {
  return callAdminApi('deletePictureComment', { picId, commentId });
}

export function modDeleteGuestbookEntry(targetUid, entryId) {
  return callAdminApi('deleteGuestbookEntry', { targetUid, entryId });
}

export function modDeleteProfileProp(targetUid, propId) {
  return callAdminApi('deleteProfileProp', { targetUid, propId });
}

export function modDeleteShout(shoutId) {
  return callAdminApi('deleteShout', { shoutId });
}

export function modClearUserAvatar(targetUid) {
  return callAdminApi('clearUserAvatar', { targetUid });
}

export function modDeleteUser(targetUid) {
  return callAdminApi('deleteUser', { targetUid });
}

export function adminSetStaffRole({ email = '', uid = '', username = '', role }) {
  return callAdminApi('setStaffRole', { email, uid, username, role });
}

export function adminWhitelistWaitlistUser({ email, displayName = '', lang = 'lu' }) {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://alex.lu';
  return callAdminApi('whitelistWaitlistUser', { email, displayName, lang, origin });
}

export function adminWhitelistAllPending({ limit = 25, excludeEmails = [], customMessage = '' } = {}) {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://alex.lu';
  return callAdminApi('whitelistAllPending', { origin, limit, excludeEmails, customMessage });
}

export function adminRevokeWhitelistUser(email) {
  return callAdminApi('revokeWhitelistUser', { email });
}

export function adminSyncAgenda() {
  return callAdminApi('syncAgenda');
}
