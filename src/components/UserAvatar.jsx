import React, { useEffect, useState } from 'react';
import { ref as rtdbRef, onValue } from 'firebase/database';
import { doc, getDoc } from 'firebase/firestore';
import { rtdb, db } from '../firebase/config.js';
import { isDefaultAvatarUrl, getDefaultAvatar, resolveAvatarUrl } from '../utils/defaultAvatar.js';

/**
 * Canonical Live User Avatar Registry
 *
 * Instead of relying on stale hardcoded avatar URLs snapshotted inside old Shoutbox
 * posts, Guestbook entries, Comments, Notifications, or AMS messages, every component
 * renders `<UserAvatar uid={uid} fallback={...} gender={...} />`.
 *
 * Each unique UID subscribes once (cached per session) to RTDB `/avatars/{uid}`.
 * If the user has not uploaded a real profile picture yet (no URL or any legacy
 * `/assets/avatars/*` placeholder), it automatically resolves to a gender-matched
 * default avatar (`default-f.jpg`, `default-m.jpg`, or `default-x.jpg`).
 */
const avatarCache = new Map(); // uid -> live url | null
const listeners = new Map();   // uid -> Set<(url) => void>
const subscribed = new Set();  // uids with active RTDB listener

const genderCache = new Map();     // uid -> 'm' | 'f' | '-'
const genderListeners = new Map(); // uid -> Set<(g) => void>
const genderFsChecked = new Set(); // uids already looked up in Firestore once

const INVALID_RTDB_KEY_RE = /[.#$\[\]\/]/;

function isValidRtdbUid(uid) {
  return typeof uid === 'string' && uid.length > 0 && !INVALID_RTDB_KEY_RE.test(uid);
}

function notifyGender(uid, g) {
  const clean = g === 'f' || g === 'm' ? g : '-';
  if (genderCache.get(uid) === clean) return;
  genderCache.set(uid, clean);
  const set = genderListeners.get(uid);
  if (set) {
    for (const fn of set) fn(clean);
  }
}

export function setLocalGenderOverride(uid, gender) {
  if (!uid) return;
  notifyGender(uid, gender);
}

function ensureGenderLookup(uid) {
  if (!isValidRtdbUid(uid) || genderCache.has(uid) || genderFsChecked.has(uid)) return;
  genderFsChecked.add(uid);
  getDoc(doc(db, 'users', uid))
    .then((uSnap) => {
      if (!uSnap.exists()) return;
      const d = uSnap.data() || {};
      notifyGender(uid, d.gender);
    })
    .catch(() => {});
}

function ensureSubscription(uid) {
  if (!isValidRtdbUid(uid) || subscribed.has(uid)) return;
  subscribed.add(uid);
  try {
    const r = rtdbRef(rtdb, `avatars/${uid}`);
    onValue(
      r,
      (snap) => {
        const val = snap.val();
        const url = typeof val === 'string' && val.length > 0 ? val : null;
        avatarCache.set(uid, url);
        const set = listeners.get(uid);
        if (set) {
          for (const fn of set) fn(url);
        }
      },
      () => {
        // ignore read errors, keep fallback
      }
    );
  } catch {
    // ignore invalid RTDB paths safely, keep fallback avatar
  }
}

export function setLocalAvatarOverride(uid, url) {
  if (!uid) return;
  avatarCache.set(uid, url || null);
  const set = listeners.get(uid);
  if (set) {
    for (const fn of set) fn(url || null);
  }
}

export function useLiveAvatar(uid, fallback, gender) {
  const validUid = isValidRtdbUid(uid) ? uid : '';
  const explicitGender = gender === 'f' || gender === 'm' ? gender : null;
  if (validUid && explicitGender && genderCache.get(validUid) !== explicitGender) {
    genderCache.set(validUid, explicitGender);
  }

  const [liveUrl, setLiveUrl] = useState(() => (validUid && avatarCache.has(validUid) ? avatarCache.get(validUid) : null));
  const [cachedGender, setCachedGender] = useState(() => (validUid && genderCache.has(validUid) ? genderCache.get(validUid) : null));

  useEffect(() => {
    if (!validUid) {
      setLiveUrl(null);
      return;
    }
    ensureSubscription(validUid);
    if (avatarCache.has(validUid)) {
      setLiveUrl(avatarCache.get(validUid));
    }
    let set = listeners.get(validUid);
    if (!set) {
      set = new Set();
      listeners.set(validUid, set);
    }
    const handler = (next) => setLiveUrl(next);
    set.add(handler);
    return () => {
      set.delete(handler);
    };
  }, [validUid]);

  const rawUrl = liveUrl || fallback || '';
  const needsGender = isDefaultAvatarUrl(rawUrl);

  useEffect(() => {
    if (!validUid || explicitGender || !needsGender) return;
    ensureGenderLookup(validUid);
    if (genderCache.has(validUid)) {
      setCachedGender(genderCache.get(validUid));
    }
    let set = genderListeners.get(validUid);
    if (!set) {
      set = new Set();
      genderListeners.set(validUid, set);
    }
    const handler = (g) => setCachedGender(g);
    set.add(handler);
    return () => {
      set.delete(handler);
    };
  }, [validUid, explicitGender, needsGender]);

  if (!needsGender) return rawUrl;
  const resolvedGender = explicitGender || cachedGender || gender || '-';
  return resolveAvatarUrl(rawUrl, resolvedGender, validUid) || getDefaultAvatar(resolvedGender, validUid);
}

export function UserAvatar({ uid, fallback, gender, alt = '', ...imgProps }) {
  const src = useLiveAvatar(uid, fallback, gender);
  return <img src={src} alt={alt} {...imgProps} />;
}

/* ============================================================================
 * Canonical Live User Display Name Registry
 * Mirrors UserAvatar: subscribes once per UID to RTDB `/names/{uid}` and falls
 * back once per session to Firestore `users/{uid}.displayName` so historical
 * Shoutbox / Comment / Guestbook / Tag entries always show the user's chosen
 * Display Name instead of an email prefix or stale handle.
 * ============================================================================ */
const nameCache = new Map();       // uid -> live displayName | null
const nameListeners = new Map();   // uid -> Set<(name) => void>
const nameSubscribed = new Set();  // uids with active RTDB listener
const nameFsChecked = new Set();   // uids already looked up in Firestore once

function notifyName(uid, next) {
  nameCache.set(uid, next);
  const set = nameListeners.get(uid);
  if (set) {
    for (const fn of set) fn(next);
  }
}

function ensureNameSubscription(uid) {
  if (!isValidRtdbUid(uid) || nameSubscribed.has(uid)) return;
  nameSubscribed.add(uid);
  try {
    const r = rtdbRef(rtdb, `names/${uid}`);
    onValue(
      r,
      (snap) => {
        const val = snap.val();
        const live = typeof val === 'string' && val.trim().length > 0 ? val.trim() : null;
        if (live) {
          notifyName(uid, live);
        } else if (!nameFsChecked.has(uid)) {
          nameFsChecked.add(uid);
          getDoc(doc(db, 'users', uid))
            .then((uSnap) => {
              if (!uSnap.exists()) return;
              const d = uSnap.data() || {};
              const resolved = String(d.displayName || '').trim() || String(d.username || '').trim() || null;
              if (resolved && !nameCache.get(uid)) {
                notifyName(uid, resolved);
              }
            })
            .catch(() => {});
        }
      },
      () => {
        // ignore read errors, keep fallback
      }
    );
  } catch {
    // ignore invalid RTDB paths safely
  }
}

export function setLocalNameOverride(uid, name) {
  if (!uid) return;
  const clean = typeof name === 'string' && name.trim().length > 0 ? name.trim() : null;
  notifyName(uid, clean);
}

export function useLiveName(uid, fallback = 'Member') {
  const validUid = isValidRtdbUid(uid) ? uid : '';
  const [liveName, setLiveName] = useState(() => (validUid && nameCache.has(validUid) ? nameCache.get(validUid) : null));

  useEffect(() => {
    if (!validUid) {
      setLiveName(null);
      return;
    }
    ensureNameSubscription(validUid);
    if (nameCache.has(validUid)) {
      setLiveName(nameCache.get(validUid));
    }
    let set = nameListeners.get(validUid);
    if (!set) {
      set = new Set();
      nameListeners.set(validUid, set);
    }
    const handler = (next) => setLiveName(next);
    set.add(handler);
    return () => {
      set.delete(handler);
    };
  }, [validUid]);

  return liveName || fallback || 'Member';
}

export function UserName({ uid, fallback = 'Member' }) {
  const name = useLiveName(uid, fallback);
  return <>{name}</>;
}
