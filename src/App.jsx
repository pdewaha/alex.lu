import React, { Suspense, lazy, useEffect, useState, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Bell,
  BellRing,
  BellOff,
  Camera,
  Calendar,
  Heart,
  TrendingUp,
  Mail,
  Home,
  Upload,
  LogIn,
  LogOut,
  X,
  Archive,
  Trash2,
  Check,
  Send,
  RefreshCw,
  ArrowRight,
  User,
  Users,
  Settings,
  ExternalLink,
  MapPin,
  Search,
  Plus,
  Shield,
  LayoutGrid,
  Layers,
  Film
} from 'lucide-react';
import { formatCoolDate, formatTimestamp, formatOnlineDuration } from './api.js';
import { trackEvent } from './analytics.js';
import { hapticPop } from './utils/haptics.js';
import {
  CATEGORIES,
  dayKey,
  tsToIso,
  sendMagicLink,
  isPendingMagicLink,
  getSavedMagicEmail,
  completeMagicLinkWithEmail,
  verifyEmailOtp,
  getPendingInviteToken,
  redeemInviteToken,
  subscribeAuth,
  signOutUser,
  connectPresence,
  subscribePresence,
  subscribeShoutbox,
  postShout,
  toggleShoutHype,
  subscribeNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  subscribeMyFriendships,
  fetchMyFriendsPage,
  updateFriendship,
  fetchRailBootstrap,
  fetchHomeData,
  fetchRandomSneakPhoto,
  fetchLocations,
  fetchEvents,
  fetchEventById,
  fetchEventDetail,
  fetchCharts,
  fetchSingles,
  fetchAgenda,
  toggleAgendaGoing,
  findOrCreateVenueNightEvent,
  MAX_UPLOAD_PHOTOS,
  uploadPartyPhotos,
  fetchAllUsersBrief,
  fetchAmsBox,
  sendAmsMessage,
  updateAmsMessage,
  deleteAmsMessage,
  updateMyProfile,
  deleteMyAccount,
  fetchMyStaffRole,
  modDeleteShout,
  modDeletePicture
} from './firebase/service.js';
import { AlexLogo } from './components/AlexLogo.jsx';
import { UserAvatar, UserName, useLiveAvatar, setLocalNameOverride, setLocalGenderOverride } from './components/UserAvatar.jsx';
import { resolveAvatarUrl } from './utils/defaultAvatar.js';
import { UserCard, VibeStats } from './components/UserCard.jsx';
import { PwaInstallBanner } from './components/PwaInstallBanner.jsx';
import { AdventTeaserCard } from './components/AdventTeaserCard.jsx';

const PhotoViewer = lazy(() => import('./components/PhotoViewer.jsx').then((m) => ({ default: m.PhotoViewer })));
const SuspectSheet = lazy(() => import('./components/SuspectSheet.jsx').then((m) => ({ default: m.SuspectSheet })));
const WaitlistSplash = lazy(() => import('./components/WaitlistSplash.jsx').then((m) => ({ default: m.WaitlistSplash })));
const LegalPage = lazy(() => import('./components/LegalPage.jsx').then((m) => ({ default: m.LegalPage })));
const AdminDashboard = lazy(() => import('./components/AdminDashboard.jsx').then((m) => ({ default: m.AdminDashboard })));
const ImageCenterModal = lazy(() => import('./components/ImageCenterModal.jsx').then((m) => ({ default: m.ImageCenterModal })));
const PushPromptModal = lazy(() => import('./components/PushPromptModal.jsx').then((m) => ({ default: m.PushPromptModal })));
const SinglesSwipeDeck = lazy(() => import('./components/SinglesSwipeDeck.jsx').then((m) => ({ default: m.SinglesSwipeDeck })));
const PhotosSwipeDeck = lazy(() => import('./components/PhotosSwipeDeck.jsx').then((m) => ({ default: m.PhotosSwipeDeck })));
const AdventCalendarView = lazy(() => import('./components/AdventCalendarView.jsx').then((m) => ({ default: m.AdventCalendarView })));
const AmsThreadView = lazy(() => import('./components/AmsThreadView.jsx').then((m) => ({ default: m.AmsThreadView })));
import {
  getWebPushState,
  enableWebPush,
  disableWebPush,
  sendTestWebPush,
  syncAppBadge
} from './pwa/pwa.js';
import { useI18n, LanguageSwitcher } from './i18n.jsx';

const VIP_PREVIEW_KEY = 'alex_lu_vip_preview';
const IS_DEV_PROJECT = import.meta.env.VITE_FIREBASE_PROJECT_ID === 'alex-lu-dev';
const SINGLES_TAB_KEY = 'alex_lu_singles_tab';
const VALID_SINGLES_TABS = new Set(['all', 'f', 'm', 'online', 'going']);

function getSavedSinglesTab() {
  try {
    const ls = localStorage.getItem(SINGLES_TAB_KEY);
    if (ls && VALID_SINGLES_TABS.has(ls)) return ls;
  } catch {
    // ignore storage limits
  }
  try {
    const match = document.cookie
      .split(';')
      .map((c) => c.trim())
      .find((c) => c.startsWith(`${SINGLES_TAB_KEY}=`));
    const val = match ? decodeURIComponent(match.split('=')[1] || '') : '';
    if (VALID_SINGLES_TABS.has(val)) return val;
  } catch {
    // ignore cookie errors
  }
  return 'all';
}

function saveSinglesTab(tab) {
  const clean = VALID_SINGLES_TABS.has(tab) ? tab : 'all';
  try {
    localStorage.setItem(SINGLES_TAB_KEY, clean);
  } catch {
    // ignore
  }
  try {
    const secure = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${SINGLES_TAB_KEY}=${encodeURIComponent(clean)}; path=/; max-age=${60 * 60 * 24 * 180}; SameSite=Lax${secure}`;
  } catch {
    // ignore
  }
}

function initVipPreview() {
  try {
    const params = new URLSearchParams(window.location.search);
    const p = window.location.pathname;
    if (params.get('preview') === '1' || params.get('vip') === '1' || p === '/preview') {
      localStorage.setItem(VIP_PREVIEW_KEY, '1');
      if (p === '/preview') {
        window.history.replaceState({}, '', '/');
      } else {
        params.delete('preview');
        params.delete('vip');
        const nextSearch = params.toString();
        window.history.replaceState({}, '', `${p}${nextSearch ? `?${nextSearch}` : ''}`);
      }
      return true;
    }
    if (params.get('preview') === '0') {
      localStorage.removeItem(VIP_PREVIEW_KEY);
      return false;
    }
    return localStorage.getItem(VIP_PREVIEW_KEY) === '1';
  } catch {
    return false;
  }
}

function parseUrlToView(pathname = window.location.pathname) {
  const parts = pathname.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
  if (parts.length === 0) return { type: 'home' };
  if (parts[0] === 'waitlist') return { type: 'waitlist' };
  if (parts[0] === 'legal' || parts[0] === 'terms' || parts[0] === 'privacy') return { type: 'legal' };
  if (parts[0] === 'events') return { type: 'nightlife', cat: 0 };
  if (parts[0] === 'event' && parts[1]) return { type: 'event', id: decodeURIComponent(parts[1]) };
  if (parts[0] === 'photo' && parts[1]) return { type: 'picture', id: decodeURIComponent(parts[1]) };
  if (parts[0] === 'u' && parts[1]) return { type: 'suspect', id: decodeURIComponent(parts[1]) };
  if (parts[0] === 'agenda') return { type: 'agenda' };
  if (parts[0] === 'singles') return { type: 'singles', sub: VALID_SINGLES_TABS.has(parts[1]) ? parts[1] : getSavedSinglesTab() };
  if (parts[0] === 'charts') return { type: 'charts', tab: parts[1] || 'pictures' };
  if (parts[0] === 'ams') return { type: 'ams' };
  if (parts[0] === 'friends') return { type: 'friends' };
  if (parts[0] === 'settings') return { type: 'settings' };
  if (parts[0] === 'admin') return { type: 'admin' };
  if (parts[0] === 'advent' || parts[0] === 'adventsfilm' || parts[0] === 'adventskalenner') return { type: 'advent' };
  return { type: 'home' };
}

function viewToUrl(v) {
  switch (v.type) {
    case 'nightlife': return '/events';
    case 'event': return `/event/${encodeURIComponent(v.id)}`;
    case 'picture': return `/photo/${encodeURIComponent(v.id)}`;
    case 'suspect': return `/u/${encodeURIComponent(v.id)}`;
    case 'agenda': return '/agenda';
    case 'singles': return `/singles/${v.sub || 'all'}`;
    case 'charts': return `/charts/${v.tab || 'pictures'}`;
    case 'ams': return '/ams';
    case 'friends': return '/friends';
    case 'settings': return '/settings';
    case 'admin': return '/admin';
    case 'advent': return '/advent';
    case 'waitlist': return '/waitlist';
    case 'legal': return '/legal';
    default: return '/';
  }
}

function getUserInitials(name = '') {
  const parts = String(name || '')
    .trim()
    .split(/[\s._-]+/)
    .filter(Boolean);
  if (parts.length === 0) return 'A';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

function shortVenueName(where = '') {
  const clean = String(where || '').trim();
  if (!clean) return '';
  return clean.split(',')[0].trim();
}

function isJustUrl(str = '') {
  return /^https?:\/\/\S+$/i.test(String(str || '').trim());
}

function cleanAgendaDescription(str = '') {
  const raw = String(str || '').trim();
  if (!raw || isJustUrl(raw)) return '';
  // Decode common HTML entities and strip any scraped HTML tags or broken attribute fragments
  const cleaned = raw
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;|&#8217;|&rsquo;/gi, "'")
    .replace(/&#8211;|&ndash;/gi, '–')
    .replace(/&#8212;|&mdash;/gi, '—')
    .replace(/&hellip;/gi, '…')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\S*\.(?:pdf|jpe?g|png|webp|html?)["']?\s*(?:title|href|target|rel|class)=["'][^"']*["']?/gi, ' ')
    .replace(/\b(?:href|title|target|rel|class|style)=["'][^"']*["']?/gi, ' ')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length >= 6 ? cleaned : '';
}

function AccountCircleAvatar({ user, onClick, className = 'ax-rail-avatar-btn' }) {
  const liveUrl = useLiveAvatar(user?.uid, user?.avatarUrl);
  const [imgFailed, setImgFailed] = useState(false);
  useEffect(() => {
    setImgFailed(false);
  }, [liveUrl]);
  const hasRealPicture = Boolean(liveUrl && !liveUrl.startsWith('/assets/avatars/') && !imgFailed);
  const label = user?.displayName || user?.username || 'Member';
  return (
    <button
      type="button"
      className={className}
      onClick={onClick}
      title={label}
      aria-label={label}
    >
      {hasRealPicture ? (
        <img src={liveUrl} alt={label} onError={() => setImgFailed(true)} />
      ) : (
        <span className="ax-rail-avatar-initials">{getUserInitials(label)}</span>
      )}
    </button>
  );
}

export default function App() {
  useEffect(() => {
    if (!IS_DEV_PROJECT) return;
    let meta = document.querySelector('meta[name="robots"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'robots';
      document.head.appendChild(meta);
    }
    meta.content = 'noindex, nofollow';
  }, []);

  return <AppMain />;
}

function AppMain() {
  const { t } = useI18n();
  const [vipPreview, setVipPreview] = useState(() => initVipPreview());
  const [authReady, setAuthReady] = useState(false);
  const [ageFrom, setAgeFrom] = useState(18);
  const [ageTo, setAgeTo] = useState(55);
  const [currentUser, setCurrentUser] = useState(null);
  const [staffRole, setStaffRole] = useState({ role: null, isOwner: false, isAdmin: false, isModerator: false });
  const [staffRoleReady, setStaffRoleReady] = useState(true);
  const [presence, setPresence] = useState({
    totalCount: 0,
    registeredCount: 0,
    anonymousCount: 0,
    registered: [],
    onlineUidSet: new Set()
  });
  const [shoutbox, setShoutbox] = useState([]);
  const [railEvents, setRailEvents] = useState([]);
  const [railPics, setRailPics] = useState([]);
  const [stats, setStats] = useState({ totalPictures: 0, totalEvents: 0 });
  const [friends, setFriends] = useState([]);
  const [unreadAms, setUnreadAms] = useState(0);

  const [openSinglesSub, setOpenSinglesSub] = useState(true);
  const [openChartsSub, setOpenChartsSub] = useState(true);
  const [railEmail, setRailEmail] = useState('');
  const [railMagicSent, setRailMagicSent] = useState('');
  const [railSending, setRailSending] = useState(false);
  const [railOtpCode, setRailOtpCode] = useState('');
  const [railVerifying, setRailVerifying] = useState(false);
  const [pushState, setPushState] = useState({
    supported: false,
    iosNeedsInstall: false,
    permission: 'default',
    subscribed: false
  });
  const [pushBusy, setPushBusy] = useState(false);
  const [pushPromptReason, setPushPromptReason] = useState('');
  const pushPromptShownRef = useRef(false);
  const pushSessionCountedRef = useRef(false);
  const [view, setView] = useState(() => parseUrlToView());
  const [toast, setToast] = useState('');

  // Modals & Profile Navigation Stack
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [needMagicEmailConfirm, setNeedMagicEmailConfirm] = useState(false);
  const [redeemingInvite, setRedeemingInvite] = useState(() => Boolean(getPendingInviteToken()));
  const [profileStack, setProfileStack] = useState([]);
  const profileStackRef = useRef([]);
  const viewRef = useRef(view);
  useEffect(() => {
    viewRef.current = view;
  }, [view]);
  const [amsComposeTarget, setAmsComposeTarget] = useState(null);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadDefaultEvent, setUploadDefaultEvent] = useState(null);
  const [eventRefreshKey, setEventRefreshKey] = useState(0);

  // Real-time Notifications Bell & Live Friendships
  const [notifications, setNotifications] = useState([]);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [friendshipByUid, setFriendshipByUid] = useState({});
  const [incomingFriendCount, setIncomingFriendCount] = useState(0);
  const [notifBusyId, setNotifBusyId] = useState('');
  const [notifDeclinedIds, setNotifDeclinedIds] = useState({});
  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const notifHistoryPushedRef = useRef(false);
  const [notifPos, setNotifPos] = useState({ top: 56, right: 248 });
  const notifRef = useRef(null);
  const notifBtnRef = useRef(null);
  const notifMobileBtnRef = useRef(null);

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 3400);
  }, []);

  const refreshRail = useCallback(async (userObj = currentUser) => {
    try {
      const r = await fetchRailBootstrap(userObj);
      setRailEvents(r.railEvents);
      setRailPics(r.railPics);
      setStats(r.stats);
      setFriends(r.friends);
      setUnreadAms(r.unreadAms);
    } catch (e) {
      console.error('Rail bootstrap error:', e);
    }
  }, [currentUser]);

  // 1. Auth Subscription + Complete Firebase Email Magic Link cleanly (no ugly browser prompt!)
  const finishMagicSignIn = useCallback(async (email) => {
    const profile = await completeMagicLinkWithEmail(email);
    setNeedMagicEmailConfirm(false);
    setCurrentUser(profile);
    showToast(
      profile.isNewUser
        ? `Wëllkomm op alex.lu, ${profile.displayName || profile.username}!`
        : `Moien ${profile.displayName || profile.username}!`
    );
    if (window.location.pathname.startsWith('/auth/magic')) {
      window.history.replaceState({}, '', '/');
      setView({ type: 'home' });
    }
  }, [showToast]);

  useEffect(() => {
    const inviteTok = getPendingInviteToken();
    if (inviteTok) {
      setRedeemingInvite(true);
      window.history.replaceState({}, '', '/');
      redeemInviteToken(inviteTok)
        .then((profile) => {
          setCurrentUser(profile);
          setView({ type: 'home' });
          showToast(
            profile?.isNewUser
              ? `Wëllkomm op alex.lu, ${profile.displayName || profile.username}!`
              : `Moien ${profile?.displayName || profile?.username || ''}!`
          );
        })
        .catch((err) => {
          showToast(err.message);
        })
        .finally(() => {
          setRedeemingInvite(false);
        });
    } else if (isPendingMagicLink()) {
      const saved = getSavedMagicEmail();
      if (saved) {
        finishMagicSignIn(saved).catch((err) => {
          setNeedMagicEmailConfirm(true);
          showToast(err.message);
        });
      } else {
        setNeedMagicEmailConfirm(true);
      }
    }

    const unsubAuth = subscribeAuth((profile) => {
      setCurrentUser(profile);
      setAuthReady(true);
      if (profile) {
        setShowAuthModal(false);
        setRailMagicSent('');
        setRailOtpCode('');
      }
    });
    return () => unsubAuth();
  }, [finishMagicSignIn, showToast]);

  // 2. Load rail & friends + resolve moderator/admin role whenever auth state changes
  const refreshStaffRole = useCallback(async () => {
    setStaffRoleReady(false);
    try {
      const r = await fetchMyStaffRole();
      setStaffRole(r);
    } finally {
      setStaffRoleReady(true);
    }
  }, []);

  useEffect(() => {
    refreshRail(currentUser);
    if (currentUser?.uid) {
      refreshStaffRole();
    } else {
      setStaffRole({ role: null, isOwner: false, isAdmin: false, isModerator: false });
      setStaffRoleReady(true);
    }
  }, [currentUser, refreshRail, refreshStaffRole]);

  // 3. RTDB Live Presence (onDisconnect) + Live Shoutbox
  useEffect(() => {
    const stopConn = connectPresence(currentUser);
    return () => stopConn();
  }, [currentUser]);

  useEffect(() => {
    const unsubPresence = subscribePresence(setPresence);
    const unsubShout = subscribeShoutbox(setShoutbox);
    return () => {
      unsubPresence();
      unsubShout();
    };
  }, []);

  // 4. Real-time Firestore Notification Bell + Live Friendships listener
  const refreshPushState = useCallback(() => {
    return getWebPushState()
      .then((st) => {
        setPushState(st);
        return st;
      })
      .catch(() => null);
  }, []);

  const canShowPushPromptNow = useCallback((st) => {
    if (!st || !st.supported || st.subscribed || st.permission !== 'default') return false;
    if (pushPromptShownRef.current) return false;
    try {
      const dismissedAt = Number(localStorage.getItem('alex_lu_push_prompt_dismissed_at') || '0');
      if (dismissedAt && Date.now() - dismissedAt < 14 * 24 * 60 * 60 * 1000) return false;
    } catch {
      // ignore storage limits
    }
    return true;
  }, []);

  const maybePromptPush = useCallback(
    async (reason = 'visit') => {
      if (!currentUser?.uid) return;
      if (currentUser.gender === '-' || !currentUser.displayName?.trim()) return;
      const st = await refreshPushState();
      if (canShowPushPromptNow(st)) {
        pushPromptShownRef.current = true;
        setPushPromptReason(reason);
      }
    },
    [currentUser, refreshPushState, canShowPushPromptNow]
  );

  const dismissPushPrompt = useCallback(() => {
    setPushPromptReason('');
    try {
      localStorage.setItem('alex_lu_push_prompt_dismissed_at', String(Date.now()));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    refreshPushState();
  }, [currentUser?.uid, refreshPushState]);

  // Smart 2nd-visit trigger: prompt after user returns for their 2nd+ signed-in session
  useEffect(() => {
    if (!currentUser?.uid) return;
    if (currentUser.gender === '-' || !currentUser.displayName?.trim()) return;
    if (pushSessionCountedRef.current) return;
    pushSessionCountedRef.current = true;

    let visits = 1;
    try {
      visits = Number(localStorage.getItem('alex_lu_signed_visits') || '0') + 1;
      localStorage.setItem('alex_lu_signed_visits', String(visits));
    } catch {
      visits = 1;
    }

    if (visits >= 2) {
      const timer = setTimeout(() => {
        maybePromptPush('visit');
      }, 2600);
      return () => clearTimeout(timer);
    }
  }, [currentUser?.uid, currentUser?.gender, currentUser?.displayName, maybePromptPush]);

  useEffect(() => {
    syncAppBadge(currentUser?.uid ? unreadNotifs + unreadAms : 0);
  }, [currentUser?.uid, unreadNotifs, unreadAms]);

  useEffect(() => {
    if (!currentUser?.uid) {
      setNotifications([]);
      setUnreadNotifs(0);
      setFriendshipByUid({});
      setIncomingFriendCount(0);
      setNotifDeclinedIds({});
      setShowNotifMenu(false);
      return;
    }
    const unsubNotifs = subscribeNotifications(currentUser.uid, ({ notifications: list, unreadCount }) => {
      setNotifications(list);
      setUnreadNotifs(unreadCount);
    });
    const unsubFriends = subscribeMyFriendships(currentUser.uid, ({ statusByUid, friends: liveFriends, incomingCount }) => {
      setFriendshipByUid(statusByUid);
      setFriends(liveFriends);
      setIncomingFriendCount(incomingCount || 0);
    });
    return () => {
      unsubNotifs();
      unsubFriends();
    };
  }, [currentUser?.uid]);

  useEffect(() => {
    const onPop = (e) => {
      const state = e.state;
      if (notifHistoryPushedRef.current && !state?.axNotifOpen) {
        notifHistoryPushedRef.current = false;
        setShowNotifMenu(false);
        return;
      }
      if (state && Array.isArray(state.axProfileStack)) {
        profileStackRef.current = state.axProfileStack;
        setProfileStack(state.axProfileStack);
        if (state.axBaseView && viewToUrl(state.axBaseView) !== viewToUrl(viewRef.current)) {
          setView(state.axBaseView);
        }
        return;
      }
      if (profileStackRef.current.length > 0) {
        profileStackRef.current = [];
        setProfileStack([]);
        const parsed = parseUrlToView();
        if (viewToUrl(parsed) !== viewToUrl(viewRef.current)) {
          setView(parsed);
        }
        return;
      }
      setView(parseUrlToView());
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    if (!showNotifMenu) return;
    const onOutside = (e) => {
      if (
        notifRef.current &&
        !notifRef.current.contains(e.target) &&
        !(notifBtnRef.current && notifBtnRef.current.contains(e.target)) &&
        !(notifMobileBtnRef.current && notifMobileBtnRef.current.contains(e.target))
      ) {
        setShowNotifMenu(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setShowNotifMenu(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [showNotifMenu]);

  function closeNotifMenu() {
    if (notifHistoryPushedRef.current) {
      notifHistoryPushedRef.current = false;
      setShowNotifMenu(false);
      window.history.back();
      return;
    }
    setShowNotifMenu(false);
  }

  function toggleNotifMenu(btnEl, isRail = true) {
    if (showNotifMenu) {
      closeNotifMenu();
      return;
    }
    if (btnEl) {
      const rect = btnEl.getBoundingClientRect();
      if (isRail && window.innerWidth > 680) {
        const railWidth = window.innerWidth <= 980 ? 210 : 238;
        setNotifPos({
          top: Math.max(10, Math.min(window.innerHeight - 360, rect.top - 4)),
          right: railWidth + 10
        });
      } else {
        setNotifPos({
          top: rect.bottom + 8,
          right: 10
        });
      }
    }
    if (window.innerWidth <= 680) {
      notifHistoryPushedRef.current = true;
      window.history.pushState({ ...(window.history.state || {}), axNotifOpen: true }, '');
    }
    setShowNotifMenu(true);
  }

  const openProfileModal = useCallback((uid) => {
    if (!uid) return;
    const prev = profileStackRef.current;
    if (prev[prev.length - 1] === uid) return;
    const next = [...prev, uid];
    profileStackRef.current = next;
    setProfileStack(next);
    window.history.pushState(
      { axProfileStack: next, axBaseView: viewRef.current },
      '',
      `/u/${encodeURIComponent(uid)}`
    );
  }, []);

  const stepBackProfileModal = useCallback(() => {
    if (profileStackRef.current.length === 0) return;
    window.history.back();
  }, []);

  const closeProfileModal = useCallback(() => {
    const depth = profileStackRef.current.length;
    if (depth === 0) return;
    window.history.go(-depth);
  }, []);

  useEffect(() => {
    if (profileStack.length === 0) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && !amsComposeTarget) {
        closeProfileModal();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [profileStack.length, amsComposeTarget, closeProfileModal]);

  function go(nextView) {
    notifHistoryPushedRef.current = false;
    setShowNotifMenu(false);
    profileStackRef.current = [];
    setProfileStack([]);
    setView(nextView);
    const targetUrl = viewToUrl(nextView);
    if (window.location.pathname !== targetUrl) {
      window.history.pushState({}, '', targetUrl);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleLogout() {
    await signOutUser().catch(() => {});
    setRailMagicSent('');
    showToast(t('toast.loggedOut'));
    go({ type: 'home' });
  }

  function openUpload(presetEvent = null) {
    if (!currentUser) {
      setShowAuthModal(true);
      showToast(t('toast.loginToUpload'));
    } else {
      setUploadDefaultEvent(presetEvent && presetEvent.id ? presetEvent : null);
      setShowUploadModal(true);
    }
  }

  async function handleRailMagicLogin(e) {
    e.preventDefault();
    if (!railEmail.trim()) return;
    setRailSending(true);
    try {
      const res = await sendMagicLink(railEmail.trim());
      setRailMagicSent(res.email);
      setRailOtpCode('');
      trackEvent('magic-link-requested', { source: 'rail' });
      showToast(`${t('rail.magicSent')} ${res.email}! ${t('rail.checkInbox')}`);
    } catch (err) {
      showToast(err.message);
    } finally {
      setRailSending(false);
    }
  }

  const handleOtpSignedIn = useCallback(
    (profile) => {
      setCurrentUser(profile);
      setShowAuthModal(false);
      setRailMagicSent('');
      setRailOtpCode('');
      showToast(
        profile?.isNewUser
          ? `Wëllkomm op alex.lu, ${profile.displayName || profile.username}!`
          : `Moien ${profile?.displayName || profile?.username || ''}!`
      );
    },
    [showToast]
  );

  async function handleRailOtpVerify(e, overrideCode) {
    if (e) e.preventDefault();
    const clean = String(overrideCode ?? railOtpCode).replace(/\D/g, '').slice(0, 6);
    if (!railMagicSent || clean.length !== 6 || railVerifying) return;
    setRailVerifying(true);
    try {
      const profile = await verifyEmailOtp(railMagicSent, clean);
      trackEvent('otp-login-success', { source: 'rail' });
      handleOtpSignedIn(profile);
    } catch (err) {
      showToast(err.message);
    } finally {
      setRailVerifying(false);
    }
  }

  async function handleQuickEnablePush() {
    if (pushBusy) return;
    setPushBusy(true);
    try {
      await enableWebPush();
      refreshPushState();
      showToast(t('push.enabledToast'));
    } catch (err) {
      showToast(err.message);
      refreshPushState();
    } finally {
      setPushBusy(false);
    }
  }

  async function handleNotifClick(n) {
    notifHistoryPushedRef.current = false;
    setShowNotifMenu(false);
    if (!n.read && currentUser) {
      markNotificationRead(currentUser.uid, n.idnotif).catch(() => {});
    }
    if (n.targetType === 'picture' && n.targetId) go({ type: 'picture', id: n.targetId });
    else if (n.targetType === 'ams') go({ type: 'ams', peerUid: n.actorUid || '' });
    else if (n.targetId) openProfileModal(n.targetId);
  }

  async function handleInlineFriendAction(e, n, decision) {
    e.stopPropagation();
    if (!currentUser || !n?.actorUid || notifBusyId) return;
    setNotifBusyId(n.idnotif);
    try {
      await updateFriendship({ uid: n.actorUid }, decision === 'accept' ? 'add' : 'remove', currentUser);
      if (!n.read) {
        markNotificationRead(currentUser.uid, n.idnotif).catch(() => {});
      }
      if (decision === 'decline') {
        setNotifDeclinedIds((prev) => ({ ...prev, [n.idnotif]: true }));
        showToast(`${n.actorName}: ${t('notif.friendDeclinedToast')}`);
      } else {
        showToast(`✓ ${n.actorName} — ${t('notif.friendAcceptedToast')}`);
      }
    } catch (err) {
      showToast(err.message);
    } finally {
      setNotifBusyId('');
    }
  }

  function notifTypeIcon(t) {
    if (t === 'vibe_pic' || t === 'vibe_user') return '♥';
    if (t === 'tag') return '🏷';
    if (t === 'friend_req' || t === 'friend_accept') return '👥';
    if (t === 'ams') return '✉';
    return '💬';
  }

  const onlineUidSet = presence.onlineUidSet || new Set();
  const needsOnboarding = Boolean(currentUser && (currentUser.gender === '-' || !currentUser.displayName?.trim()));
  const pendingMagic = isPendingMagicLink();
  const waitlistGateEnabled = import.meta.env.VITE_WAITLIST_GATE !== 'false';
  const forceWaitlist = view.type === 'waitlist';
  const canBypassWaitlist = Boolean(currentUser || vipPreview);
  const showWaitlistGate =
    forceWaitlist || (waitlistGateEnabled && !canBypassWaitlist && !pendingMagic && !redeemingInvite && !needMagicEmailConfirm);

  // Legal / Terms / GDPR page is always publicly accessible (before or after splash gate)
  if (view.type === 'legal') {
    return (
      <>
        <Suspense fallback={<div style={{ minHeight: '100vh', background: 'var(--bg-paper)' }} />}>
          <LegalPage
            onBack={() => {
              if (!waitlistGateEnabled || canBypassWaitlist) go({ type: 'home' });
              else go({ type: 'waitlist' });
            }}
          />
        </Suspense>
        {toast && <div className="ax-toast">{toast}</div>}
      </>
    );
  }

  // Avoid flashing the splash gate while Firebase restores an already signed-in / invited session
  if (
    waitlistGateEnabled &&
    (!authReady || redeemingInvite) &&
    !vipPreview &&
    !forceWaitlist &&
    !pendingMagic
  ) {
    return <div style={{ minHeight: '100vh', background: 'var(--bg-paper)' }} />;
  }

  if (showWaitlistGate) {
    return (
      <>
        <Suspense fallback={<div style={{ minHeight: '100vh', background: 'var(--bg-paper)' }} />}>
          <WaitlistSplash
            onSignedIn={handleOtpSignedIn}
            onOpenLegal={() => go({ type: 'legal' })}
            onEnterPreview={
              canBypassWaitlist
                ? () => {
                    setVipPreview(true);
                    go({ type: 'home' });
                  }
                : null
            }
            onToast={showToast}
          />
        </Suspense>

        {showAuthModal && !currentUser && (
          <AuthModal
            onClose={() => setShowAuthModal(false)}
            onSignedIn={handleOtpSignedIn}
            onToast={showToast}
          />
        )}

        {needMagicEmailConfirm && (
          <MagicEmailConfirmModal
            onSubmit={finishMagicSignIn}
            onCancel={() => {
              setNeedMagicEmailConfirm(false);
              window.history.replaceState({}, '', '/');
            }}
            onToast={showToast}
          />
        )}

        {toast && <div className="ax-toast">{toast}</div>}
      </>
    );
  }

  return (
    <div className="ax-shell" data-view={view.type}>
      {/* ============================================================
          LEFT/MAIN EDITORIAL CANVAS + MASTHEAD
          ============================================================ */}
      <div className="ax-main-col">
        <header className="ax-masthead">
          <div className="ax-brand" onClick={() => go({ type: 'home' })}>
            <AlexLogo />
          </div>

          <div className="ax-masthead-right">
            <div className="ax-masthead-controls">
              <span className="ax-desktop-only-lang">
                <LanguageSwitcher compact />
              </span>

              {currentUser ? (
                <>
                  <button
                    type="button"
                    className={`ax-bell-btn ax-mobile-only-bell ${view.type === 'ams' ? 'open' : ''}`}
                    onClick={() => go({ type: 'ams' })}
                    title={t('nav.yourAms')}
                    aria-label={t('nav.yourAms')}
                  >
                    <Mail size={16} strokeWidth={2.2} />
                    {unreadAms > 0 && (
                      <span className="ax-bell-badge">{unreadAms > 9 ? '9+' : unreadAms}</span>
                    )}
                  </button>
                  <button
                    type="button"
                    className={`ax-bell-btn ax-mobile-only-bell ${view.type === 'friends' ? 'open' : ''}`}
                    onClick={() => go({ type: 'friends' })}
                    title={t('nav.friends')}
                    aria-label={t('nav.friends')}
                  >
                    <Users size={17} strokeWidth={2.2} />
                    {incomingFriendCount > 0 && (
                      <span className="ax-bell-badge">{incomingFriendCount > 9 ? '9+' : incomingFriendCount}</span>
                    )}
                  </button>
                  <button
                    ref={notifMobileBtnRef}
                    type="button"
                    className={`ax-bell-btn ax-mobile-only-bell ${showNotifMenu ? 'open' : ''}`}
                    onClick={() => toggleNotifMenu(notifMobileBtnRef.current, false)}
                    title={t('nav.notifications')}
                    aria-label={t('nav.notifications')}
                  >
                    <Bell size={18} strokeWidth={2.2} />
                    {unreadNotifs > 0 && (
                      <span className="ax-bell-badge">{unreadNotifs > 9 ? '9+' : unreadNotifs}</span>
                    )}
                  </button>
                  <AccountCircleAvatar
                    user={currentUser}
                    className={`ax-bell-btn ax-mobile-only-bell ax-mobile-avatar-btn ${profileStack[profileStack.length - 1] === currentUser.uid ? 'open' : ''}`}
                    onClick={() => openProfileModal(currentUser.uid)}
                  />
                </>
              ) : (
                <button
                  type="button"
                  className="ax-btn ax-btn-dark ax-btn-sm ax-mobile-only-login"
                  onClick={() => setShowAuthModal(true)}
                >
                  <LogIn size={13} /> {t('common.login')}
                </button>
              )}
            </div>

            <div className="ax-masthead-upload">
              <button className="ax-btn ax-btn-crimson ax-btn-sm" onClick={openUpload}>
                <Upload size={13} /> {t('nav.uploadPhotos')}
              </button>
            </div>
          </div>
        </header>

        <main className="ax-container">
          <Suspense fallback={<div className="ax-card"><div className="ax-card-body">{t('common.loading')}</div></div>}>
          {view.type === 'home' && (
            <EditorialHomeView
              ageFrom={ageFrom}
              ageTo={ageTo}
              currentUser={currentUser}
              staffRole={staffRole}
              presence={presence}
              shoutbox={shoutbox}
              onOpenEvent={(id) => go({ type: 'event', id })}
              onOpenPicture={(id) => go({ type: 'picture', id })}
              onOpenUser={openProfileModal}
              onOpenAgenda={() => go({ type: 'agenda' })}
              onOpenSingles={() => go({ type: 'singles', sub: 'going' })}
              onOpenTopSingleMobile={(uid) => go({ type: 'charts', tab: 'singles', startId: uid })}
              onOpenTopPicMobile={(picId) => go({ type: 'charts', tab: 'pictures', startId: picId })}
              onOpenPhotoCharts={() => go({ type: 'charts', tab: 'pictures' })}
              onOpenAdvent={() => go({ type: 'advent' })}
              onOpenUpload={openUpload}
              onUserGoingChanged={({ goingEventIds, nextEvent }) =>
                setCurrentUser((prev) =>
                  prev
                    ? { ...prev, goingEventIds, goingThisWeekend: goingEventIds.length > 0, nextEvent }
                    : prev
                )
              }
              onRequireLogin={() => setShowAuthModal(true)}
              onToast={showToast}
            />
          )}

          {view.type === 'nightlife' && (
            <NightlifeView
              initialCat={view.cat || 0}
              onOpenEvent={(id) => go({ type: 'event', id })}
              onOpenUpload={openUpload}
            />
          )}

          {view.type === 'event' && (
            <EventGalleryView
              eventId={view.id}
              refreshKey={eventRefreshKey}
              staffRole={staffRole}
              onOpenPicture={(id) => go({ type: 'picture', id })}
              onOpenUser={openProfileModal}
              onBack={() => go({ type: 'nightlife', cat: 0 })}
              onUploadHere={(evObj) => openUpload(evObj)}
              onToast={showToast}
            />
          )}

          {view.type === 'picture' && (
            <PhotoViewer
              pictureId={view.id}
              currentUser={currentUser}
              staffRole={staffRole}
              onlineUidSet={onlineUidSet}
              onNavigatePicture={(id, { replace = false } = {}) => {
                if (replace) {
                  setView({ type: 'picture', id });
                  window.history.replaceState({}, '', `/photo/${encodeURIComponent(id)}`);
                } else {
                  go({ type: 'picture', id });
                }
              }}
              onOpenEvent={(id) => go({ type: 'event', id })}
              onOpenUser={openProfileModal}
              onRequireLogin={() => setShowAuthModal(true)}
              onToast={showToast}
            />
          )}

          {view.type === 'charts' && (
            <ChartsView
              initialTab={view.tab === 'top' ? 'pictures' : view.tab || 'pictures'}
              initialItemId={view.startId || ''}
              ageFrom={ageFrom}
              ageTo={ageTo}
              currentUser={currentUser}
              onlineUidSet={onlineUidSet}
              onChangeTab={(tab) => go({ type: 'charts', tab })}
              onOpenPicture={(id) => go({ type: 'picture', id })}
              onOpenEvent={(id) => go({ type: 'event', id })}
              onOpenUser={openProfileModal}
              onComposeAms={(u) => {
                if (!currentUser) setShowAuthModal(true);
                else setAmsComposeTarget(u);
              }}
              onRequireLogin={() => setShowAuthModal(true)}
              onToast={showToast}
            />
          )}

          {view.type === 'agenda' && (
            <AgendaView
              currentUser={currentUser}
              onOpenUser={openProfileModal}
              onOpenGallery={(gid) => go({ type: 'event', id: gid })}
              onUserGoingChanged={({ goingEventIds, nextEvent }) =>
                setCurrentUser((prev) =>
                  prev
                    ? { ...prev, goingEventIds, goingThisWeekend: goingEventIds.length > 0, nextEvent }
                    : prev
                )
              }
              onRequireLogin={() => setShowAuthModal(true)}
              onToast={showToast}
            />
          )}

          {view.type === 'singles' && (
            <SinglesView
              sub={view.sub || getSavedSinglesTab()}
              ageFrom={ageFrom}
              ageTo={ageTo}
              currentUser={currentUser}
              onlineUidSet={onlineUidSet}
              onChangeAge={(f, t) => { setAgeFrom(f); setAgeTo(t); }}
              onChangeSub={(sub) => {
                saveSinglesTab(sub);
                go({ type: 'singles', sub });
              }}
              onOpenUser={openProfileModal}
              onComposeAms={(u) => {
                if (!currentUser) setShowAuthModal(true);
                else setAmsComposeTarget(u);
              }}
              onRequireLogin={() => setShowAuthModal(true)}
              onToast={showToast}
            />
          )}

          {view.type === 'suspect' && (
            <SuspectSheet
              userId={view.id}
              currentUser={currentUser}
              staffRole={staffRole}
              presence={presence}
              onOpenUser={openProfileModal}
              onOpenPicture={(id) => go({ type: 'picture', id })}
              onOpenAgenda={() => go({ type: 'agenda' })}
              onComposeAms={(u) => {
                if (!currentUser) setShowAuthModal(true);
                else setAmsComposeTarget(u);
              }}
              onEditProfile={() => go({ type: 'settings' })}
              onAccountDeleted={() => go({ type: 'home' })}
              onRefreshMeta={() => refreshRail(currentUser)}
              onToast={showToast}
            />
          )}

          {view.type === 'ams' && (
            <AmsThreadView
              currentUser={currentUser}
              onlineUidSet={onlineUidSet}
              initialPeerUid={view.peerUid || ''}
              onOpenUser={openProfileModal}
              onOpenPicture={(id) => go({ type: 'picture', id })}
              onRefreshMeta={() => refreshRail(currentUser)}
              onToast={showToast}
            />
          )}

          {view.type === 'friends' && (
            <FriendsView
              currentUser={currentUser}
              friendshipByUid={friendshipByUid}
              onlineUidSet={onlineUidSet}
              onOpenUser={openProfileModal}
              onComposeAms={(u) => setAmsComposeTarget(u)}
              onExploreMembers={() => go({ type: 'singles', sub: 'all' })}
              onRequireLogin={() => setShowAuthModal(true)}
              onToast={showToast}
            />
          )}

          {view.type === 'advent' && (
            <AdventCalendarView
              onBack={() => go({ type: 'home' })}
              onToast={showToast}
            />
          )}

          {view.type === 'admin' && (
            <AdminDashboard
              staffRole={staffRole}
              onOpenUser={openProfileModal}
              onOpenEvent={(id) => go({ type: 'event', id })}
              onStaffRoleChanged={() => {
                refreshStaffRole();
                refreshRail(currentUser);
              }}
              onToast={showToast}
            />
          )}

          {view.type === 'settings' && (
            <SettingsView
              currentUser={currentUser}
              onSaved={(updated) => {
                setCurrentUser(updated);
                if (updated?.uid && updated?.displayName) {
                  setLocalNameOverride(updated.uid, updated.displayName);
                }
                if (updated?.uid && updated?.gender) {
                  setLocalGenderOverride(updated.uid, updated.gender);
                }
                showToast(t('toast.profileSaved'));
              }}
              onDeleted={() => {
                trackEvent('account-deleted');
                setCurrentUser(null);
                showToast(t('toast.accountDeleted'));
                go({ type: 'home' });
              }}
              onLogout={handleLogout}
              onPushChanged={refreshPushState}
              onToast={showToast}
            />
          )}
          </Suspense>

          <footer className="ax-site-footer">
            <span className="mono ax-site-footer-meta">
              alex.lu · EST. 2000 · {t('nav.privateExpShort')}
            </span>
            <div className="ax-site-footer-links">
              <button
                type="button"
                className="ax-site-footer-btn"
                onClick={() => go({ type: 'legal' })}
              >
                {t('nav.legalFooter')}
              </button>
              <span className="ax-site-footer-sep" aria-hidden="true">·</span>
              <a
                href="https://www.tauworks.org"
                target="_blank"
                rel="noopener noreferrer"
                className="ax-site-footer-link"
              >
                {t('nav.madeBy')} <strong>www.tauworks.org</strong> ↗
              </a>
            </div>
          </footer>
        </main>
      </div>

      {/* ============================================================
          RIGHT-HAND 35MM FILMSTRIP NAVIGATION PANE
          ============================================================ */}
      <aside className="ax-rail">
        <div className="ax-rail-inner">
          {/* // ACCOUNT — ALWAYS AT THE TOP */}
          <div className="ax-rail-account-box">
            <div className="ax-rail-section-title" style={{ marginBottom: 8 }}>
              <span><b>//</b>account</span>
              {currentUser ? (
                <span style={{ color: '#22c55e' }}>● LIVE</span>
              ) : (
                <span style={{ color: '#f59e0b' }}>LU 00</span>
              )}
            </div>
            {currentUser ? (
              <div className="ax-rail-nav">
                <div className="ax-rail-account-bar">
                  <div className="ax-rail-account-icons">
                    <AccountCircleAvatar
                      user={currentUser}
                      onClick={() => openProfileModal(currentUser.uid)}
                    />
                    <button
                      ref={notifBtnRef}
                      type="button"
                      className={`ax-rail-bell-btn ${showNotifMenu ? 'open' : ''} ${unreadNotifs > 0 ? 'has-unread' : ''}`}
                      onClick={() => toggleNotifMenu(notifBtnRef.current, true)}
                      title={t('nav.notifications')}
                      aria-label={t('nav.notifications')}
                    >
                      <Bell size={14} strokeWidth={2.3} />
                      {unreadNotifs > 0 && (
                        <span className="ax-rail-bell-badge">{unreadNotifs > 9 ? '9+' : unreadNotifs}</span>
                      )}
                    </button>
                    <button
                      type="button"
                      className={`ax-rail-bell-btn ${view.type === 'ams' ? 'active' : ''} ${unreadAms > 0 ? 'has-unread' : ''}`}
                      onClick={() => go({ type: 'ams' })}
                      title={t('nav.yourAms')}
                      aria-label={t('nav.yourAms')}
                    >
                      <Mail size={14} strokeWidth={2.3} />
                      {unreadAms > 0 && (
                        <span className="ax-rail-bell-badge">{unreadAms > 9 ? '9+' : unreadAms}</span>
                      )}
                    </button>
                    <button
                      type="button"
                      className={`ax-rail-bell-btn ${view.type === 'friends' ? 'active' : ''} ${incomingFriendCount > 0 ? 'has-unread' : ''}`}
                      onClick={() => go({ type: 'friends' })}
                      title={t('nav.friends')}
                      aria-label={t('nav.friends')}
                    >
                      <Users size={14} strokeWidth={2.3} />
                      {incomingFriendCount > 0 && (
                        <span className="ax-rail-bell-badge">{incomingFriendCount > 9 ? '9+' : incomingFriendCount}</span>
                      )}
                    </button>
                  </div>
                  <button className="ax-btn ax-btn-ghost-dark ax-btn-sm" style={{ padding: '5px 7px' }} onClick={handleLogout} title={t('common.logout')}>
                    <LogOut size={13} />
                  </button>
                </div>
                <button className={`ax-rail-link ${profileStack[profileStack.length - 1] === currentUser.uid ? 'active' : ''}`} onClick={() => openProfileModal(currentUser.uid)}>
                  <span className="ax-rail-link-left"><User size={14} /> {t('nav.yourProfile')}</span>
                </button>
                <button className={`ax-rail-link ${view.type === 'settings' ? 'active' : ''}`} onClick={() => go({ type: 'settings' })}>
                  <span className="ax-rail-link-left"><Settings size={14} /> {t('nav.settings')}</span>
                </button>
                {staffRole.isModerator && (
                  <button
                    className={`ax-rail-link ${view.type === 'admin' ? 'active' : ''}`}
                    style={{ color: '#f59e0b' }}
                    onClick={() => go({ type: 'admin' })}
                  >
                    <span className="ax-rail-link-left"><Shield size={14} /> {t('nav.admin')}</span>
                    <span className="mono" style={{ fontSize: 9.5, color: '#f59e0b' }}>{(staffRole.role || 'MOD').toUpperCase()}</span>
                  </button>
                )}
              </div>
            ) : railMagicSent ? (
              <form onSubmit={handleRailOtpVerify} style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 11.5 }}>
                <div style={{ color: '#e4e4e7', lineHeight: 1.35 }}>
                  {t('rail.magicSent')} <strong style={{ color: '#fff' }}>{railMagicSent}</strong>.
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  className="ax-rail-input ax-rail-otp-input"
                  placeholder={t('auth.otpPlaceholder')}
                  value={railOtpCode}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                    setRailOtpCode(digits);
                    if (digits.length === 6) {
                      handleRailOtpVerify(null, digits);
                    }
                  }}
                />
                <button
                  type="submit"
                  className="ax-btn ax-btn-crimson ax-btn-sm"
                  style={{ width: '100%' }}
                  disabled={railVerifying || railOtpCode.length !== 6}
                >
                  {railVerifying ? t('auth.otpVerifying') : t('auth.otpVerify')}
                </button>
                <button
                  type="button"
                  className="ax-btn ax-btn-ghost-dark ax-btn-sm"
                  style={{ width: '100%' }}
                  onClick={() => {
                    setRailMagicSent('');
                    setRailOtpCode('');
                  }}
                >
                  {t('rail.otherEmail')}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRailMagicLogin} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <input
                  type="email"
                  className="ax-rail-input"
                  placeholder="Email"
                  value={railEmail}
                  onChange={(e) => setRailEmail(e.target.value)}
                  required
                />
                <button type="submit" className="ax-btn ax-btn-crimson ax-btn-sm" style={{ width: '100%' }} disabled={railSending}>
                  {railSending ? t('rail.sendingLink') : t('common.login')}
                </button>
              </form>
            )}
          </div>

          {/* // EXPLORE */}
          <div>
            <div className="ax-rail-section-title">
              <span><b>//</b>explore</span>
            </div>
            <nav className="ax-rail-nav">
              <button className={`ax-rail-link ${view.type === 'home' ? 'active' : ''}`} onClick={() => go({ type: 'home' })}>
                <span className="ax-rail-link-left"><Home size={14} /> {t('nav.home')}</span>
              </button>

              <button
                className={`ax-rail-link ${view.type === 'singles' ? 'active' : ''}`}
                onClick={() => { setOpenSinglesSub((s) => !s); go({ type: 'singles', sub: getSavedSinglesTab() }); }}
              >
                <span className="ax-rail-link-left"><Heart size={14} /> {t('nav.singles')}</span>
              </button>
              {openSinglesSub && (
                <div className="ax-rail-sub">
                  <button className={view.type === 'singles' && view.sub === 'f' ? 'active' : ''} onClick={() => { saveSinglesTab('f'); go({ type: 'singles', sub: 'f' }); }}>
                    {t('nav.women')}
                  </button>
                  <button className={view.type === 'singles' && view.sub === 'm' ? 'active' : ''} onClick={() => { saveSinglesTab('m'); go({ type: 'singles', sub: 'm' }); }}>
                    {t('nav.men')}
                  </button>
                  <button className={view.type === 'singles' && view.sub === 'online' ? 'active' : ''} onClick={() => { saveSinglesTab('online'); go({ type: 'singles', sub: 'online' }); }}>
                    {t('nav.singlesOnline')}
                  </button>
                  <button className={view.type === 'singles' && view.sub === 'going' ? 'active' : ''} onClick={() => { saveSinglesTab('going'); go({ type: 'singles', sub: 'going' }); }}>
                    {t('nav.singlesGoing')}
                  </button>
                </div>
              )}

              <button
                className={`ax-rail-link ${view.type === 'charts' ? 'active' : ''}`}
                onClick={() => { setOpenChartsSub((s) => !s); go({ type: 'charts', tab: 'pictures' }); }}
              >
                <span className="ax-rail-link-left"><TrendingUp size={14} /> {t('nav.charts')}</span>
              </button>
              {openChartsSub && (
                <div className="ax-rail-sub">
                  <button className={view.type === 'charts' && (view.tab === 'pictures' || view.tab === 'top') ? 'active' : ''} onClick={() => go({ type: 'charts', tab: 'pictures' })}>
                    {t('nav.chartsPhotos')}
                  </button>
                  <button className={view.type === 'charts' && view.tab === 'users' ? 'active' : ''} onClick={() => go({ type: 'charts', tab: 'users' })}>
                    {t('nav.chartsMembers')}
                  </button>
                  <button className={view.type === 'charts' && view.tab === 'singles' ? 'active' : ''} onClick={() => go({ type: 'charts', tab: 'singles' })}>
                    {t('nav.singles')}
                  </button>
                </div>
              )}

              <button className={`ax-rail-link ${view.type === 'nightlife' ? 'active' : ''}`} onClick={() => go({ type: 'nightlife', cat: 0 })}>
                <span className="ax-rail-link-left"><Camera size={14} /> {t('nav.allEventsPhotos')}</span>
              </button>

              <button className={`ax-rail-link ${view.type === 'agenda' ? 'active' : ''}`} onClick={() => go({ type: 'agenda' })}>
                <span className="ax-rail-link-left"><Calendar size={14} /> {t('nav.agenda')}</span>
              </button>

              <button className={`ax-rail-link ${view.type === 'advent' ? 'active' : ''}`} onClick={() => go({ type: 'advent' })}>
                <span className="ax-rail-link-left"><Film size={14} /> Adventsfilm</span>
                <span className="mono" style={{ fontSize: 9.5, fontWeight: 700, background: 'var(--crimson)', color: '#fff', padding: '1px 5px', borderRadius: 4 }}>24</span>
              </button>
            </nav>
          </div>

          {/* // 35MM ROLL */}
          <div>
            <div className="ax-rail-section-title">
              <span><b>//</b>35mm roll</span>
              <span style={{ color: '#f59e0b' }}>{stats.totalPictures || railPics.length} pix</span>
            </div>
            <div className="ax-rail-filmstrip">
              {railPics.map((p, idx) => (
                <div
                  key={p.id}
                  className="ax-rail-frame"
                  onClick={() => go({ type: 'picture', id: p.id })}
                  title={`${p.locationName} — ${p.eventName}`}
                >
                  <img src={p.thumbUrl || p.imgUrl} alt={p.eventName} />
                  <span className="ax-rail-frame-num">{String(idx + 1).padStart(2, '0')}A</span>
                </div>
              ))}
            </div>
          </div>

          {/* // NEI EVENTS */}
          <div>
            <div className="ax-rail-section-title">
              <span><b>//</b>{t('rail.newEvents')}</span>
              <a onClick={() => go({ type: 'nightlife', cat: 0 })} style={{ color: '#a1a1aa', fontSize: 10 }}>{t('common.all')} →</a>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {railEvents.slice(0, 4).map((ev) => (
                <div key={ev.id} className="ax-rail-event-pill" onClick={() => go({ type: 'event', id: ev.id })}>
                  <img src={ev.thumbUrl || '/assets/events/club-melusina.jpg'} alt={ev.name} />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {ev.name}
                    </div>
                    <div className="mono" style={{ fontSize: 10, color: '#a1a1aa' }}>
                      {ev.locationName} · {(ev.pictureCount || 0) > 0 ? `${ev.pictureCount}p` : formatCoolDate(ev.dateKey || tsToIso(ev.eventDate))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* // FRENN */}
          {currentUser && friends.length > 0 && (
            <div>
              <div className="ax-rail-section-title">
                <span><b>//</b>{t('rail.friends')}</span>
              </div>
              <div className="ax-rail-nav">
                {friends.map((f) => {
                  const isOn = onlineUidSet.has(f.uid);
                  return (
                    <button
                      key={f.uid}
                      className="ax-rail-link"
                      style={{ padding: '4px 8px', fontSize: 12 }}
                      onClick={() => openProfileModal(f.uid)}
                    >
                      <span><UserName uid={f.uid} fallback={f.displayName || f.username} /></span>
                      <span style={{ color: isOn ? '#22c55e' : '#52525b', fontSize: 10 }}>
                        {isOn ? '●' : '○'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {/* // LEGAL FOOTER LINK IN RAIL */}
          <div style={{ marginTop: 'auto', paddingTop: 10, borderTop: '1px solid #27272a', fontSize: 10.5, color: '#71717a', display: 'flex', flexDirection: 'column', gap: 4 }}>
            <button
              type="button"
              onClick={() => go({ type: 'legal' })}
              style={{ border: 'none', background: 'transparent', color: '#a1a1aa', padding: 0, textAlign: 'left', fontSize: 11, fontWeight: 600 }}
            >
              {t('nav.legalFooter')}
            </button>
            <span className="mono" style={{ fontSize: 9.5, color: '#52525b' }}>
              {t('nav.privateExpShort')}
            </span>
            <a
              href="https://www.tauworks.org"
              target="_blank"
              rel="noopener noreferrer"
              className="mono ax-rail-credit-link"
            >
              www.tauworks.org ↗
            </a>
          </div>
        </div>

        {/* Vertical 35mm Sprockets */}
        <div className="ax-rail-sprockets" aria-hidden="true">
          <span>ALEX 400</span>
          <span>12A</span>
          <span>LU 00</span>
          <span>13A</span>
          <span>35MM</span>
          <span>14A</span>
        </div>
      </aside>

      {/* MOBILE BOTTOM NAV (<680px) — Portaled to body so fixed positioning is rock-solid */}
      {createPortal(
        <nav className="ax-mobile-nav">
          <button className={view.type === 'home' ? 'active' : ''} onClick={() => go({ type: 'home' })}>
            <Home size={18} /><span>{t('nav.home')}</span>
          </button>
          <button className={view.type === 'singles' ? 'active' : ''} onClick={() => go({ type: 'singles', sub: getSavedSinglesTab() })}>
            <Heart size={18} /><span>{t('nav.singles')}</span>
          </button>
          <button className={view.type === 'charts' ? 'active' : ''} onClick={() => go({ type: 'charts', tab: 'pictures' })}>
            <TrendingUp size={18} /><span>{t('nav.charts')}</span>
          </button>
          <button className={['nightlife', 'event', 'picture'].includes(view.type) ? 'active' : ''} onClick={() => go({ type: 'nightlife', cat: 0 })}>
            <Camera size={18} /><span>{t('common.events')}</span>
          </button>
          <button className={view.type === 'agenda' ? 'active' : ''} onClick={() => go({ type: 'agenda' })}>
            <Calendar size={18} /><span>{t('nav.agenda')}</span>
          </button>
        </nav>,
        document.body
      )}

      {/* NOTIFICATION FEED POPOVER (Portaled cleanly outside rail, anchored to // account) */}
      {currentUser && showNotifMenu &&
        createPortal(
          <div
            ref={notifRef}
            className="ax-notif-dropdown ax-notif-portal"
            style={{ top: notifPos.top, right: notifPos.right }}
          >
            <div className="ax-notif-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button
                  type="button"
                  className="ax-btn ax-btn-ghost-dark ax-btn-sm ax-mobile-only-back"
                  onClick={closeNotifMenu}
                >
                  ← {t('common.back')}
                </button>
                <strong style={{ fontSize: 15 }}>{t('nav.notifications')}</strong>
              </div>
              {unreadNotifs > 0 && (
                <button
                  type="button"
                  className="ax-btn ax-btn-ghost-dark ax-btn-sm"
                  style={{ fontSize: 12, padding: '4px 10px' }}
                  onClick={() => markAllNotificationsRead(currentUser.uid, notifications)}
                >
                  {t('nav.markAllRead')}
                </button>
              )}
            </div>
            {pushState.supported && !pushState.subscribed && pushState.permission !== 'denied' && (
              <div className="ax-notif-push-bar">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <BellRing size={13} color="#f59e0b" /> {t('push.title')}
                </span>
                <button
                  type="button"
                  className="ax-btn ax-btn-crimson ax-btn-sm"
                  style={{ padding: '3px 9px', fontSize: 11 }}
                  disabled={pushBusy}
                  onClick={handleQuickEnablePush}
                >
                  {t('push.quickEnable')}
                </button>
              </div>
            )}
            <div className="ax-notif-list">
              {notifications.length === 0 ? (
                <div style={{ padding: '20px 14px', textAlign: 'center', color: 'var(--ink-muted)', fontSize: 12.5 }}>
                  {t('nav.noNotifications')}
                </div>
              ) : (
                notifications.map((n) => {
                  const friendRel = n.type === 'friend_req' ? friendshipByUid[n.actorUid] : null;
                  const isBusy = notifBusyId === n.idnotif;
                  const wasDeclined = Boolean(notifDeclinedIds[n.idnotif]);
                  return (
                    <div
                      key={n.idnotif}
                      role="button"
                      tabIndex={0}
                      className={`ax-notif-item ${!n.read ? 'unread' : ''}`}
                      onClick={() => handleNotifClick(n)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleNotifClick(n);
                        }
                      }}
                    >
                      <div className="ax-notif-avatar-wrap">
                        <UserAvatar uid={n.actorUid} fallback={n.actorAvatar} alt={n.actorName} />
                        <span className="ax-notif-type-badge">{notifTypeIcon(n.type)}</span>
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 12.5, lineHeight: 1.35, color: 'var(--ink)' }}>
                          <strong>{n.actorName}</strong> {n.message}
                        </div>
                        <div className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)', marginTop: 3 }}>
                          {formatTimestamp(tsToIso(n.createdAt))}
                        </div>

                        {n.type === 'friend_req' && friendRel === 'incoming' && (
                          <div className="ax-notif-actions">
                            <button
                              type="button"
                              className="ax-notif-btn-confirm"
                              disabled={isBusy}
                              onClick={(e) => handleInlineFriendAction(e, n, 'accept')}
                            >
                              <Check size={12} /> {t('notif.confirmFriend')}
                            </button>
                            <button
                              type="button"
                              className="ax-notif-btn-decline"
                              disabled={isBusy}
                              onClick={(e) => handleInlineFriendAction(e, n, 'decline')}
                            >
                              <X size={12} /> {t('notif.declineFriend')}
                            </button>
                          </div>
                        )}

                        {n.type === 'friend_req' && friendRel === 'friend' && (
                          <div className="ax-notif-status-pill accepted">
                            <Check size={11} /> {t('notif.nowFriends')}
                          </div>
                        )}

                        {n.type === 'friend_req' && !friendRel && wasDeclined && (
                          <div className="ax-notif-status-pill declined">
                            {t('notif.declined')}
                          </div>
                        )}
                      </div>
                      {!n.read && <span className="ax-notif-dot" />}
                    </div>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}

      {/* PROFILE PAGE STACK (Full-screen native stack on mobile, modal on desktop; preserves underlying page without reload) */}
      {profileStack.length > 0 &&
        createPortal(
          <div className="ax-modal-backdrop ax-profile-backdrop" onClick={closeProfileModal}>
            <div className="ax-profile-modal" onClick={(e) => e.stopPropagation()}>
              <div className="ax-modal-head ax-profile-stack-head">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <button
                    type="button"
                    className={`ax-btn ax-btn-ghost-dark ax-btn-sm ${profileStack.length > 1 ? '' : 'ax-mobile-only-back'}`}
                    onClick={stepBackProfileModal}
                  >
                    ← {t('common.back')}
                  </button>
                  <strong style={{ fontSize: 15 }}>{t('profile.modalTitle')}</strong>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {currentUser && profileStack[profileStack.length - 1] === currentUser.uid && (
                    <>
                      {staffRole?.isModerator && (
                        <button
                          type="button"
                          className="ax-btn ax-btn-ghost-dark ax-btn-sm ax-mobile-only-back"
                          style={{ color: '#f59e0b' }}
                          onClick={() => go({ type: 'admin' })}
                          title={t('nav.admin')}
                          aria-label={t('nav.admin')}
                        >
                          <Shield size={15} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="ax-btn ax-btn-ghost-dark ax-btn-sm ax-mobile-only-back"
                        onClick={() => go({ type: 'settings' })}
                        title={t('nav.settings')}
                        aria-label={t('nav.settings')}
                      >
                        <Settings size={15} />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className="ax-btn ax-btn-ghost-dark ax-btn-sm ax-desktop-only-close"
                    onClick={closeProfileModal}
                    title={`${t('common.close')} (Esc)`}
                  >
                    <X size={15} />
                  </button>
                </div>
              </div>
              {profileStack.map((uid, idx) => (
                <div
                  key={`${uid}-${idx}`}
                  className="ax-profile-modal-body"
                  style={{ display: idx === profileStack.length - 1 ? 'block' : 'none' }}
                >
                  <Suspense fallback={<div className="ax-card"><div className="ax-card-body">{t('common.loading')}</div></div>}>
                  <SuspectSheet
                    userId={uid}
                    currentUser={currentUser}
                    staffRole={staffRole}
                    presence={presence}
                    onOpenUser={openProfileModal}
                    onOpenPicture={(id) => {
                      go({ type: 'picture', id });
                    }}
                    onOpenAgenda={() => {
                      go({ type: 'agenda' });
                    }}
                    onComposeAms={(u) => {
                      if (!currentUser) setShowAuthModal(true);
                      else setAmsComposeTarget(u);
                    }}
                    onEditProfile={() => {
                      go({ type: 'settings' });
                    }}
                    onAccountDeleted={closeProfileModal}
                    onRefreshMeta={() => refreshRail(currentUser)}
                    onToast={showToast}
                  />
                  </Suspense>
                </div>
              ))}
            </div>
          </div>,
          document.body
        )}

      {/* MODALS */}
      {showAuthModal && !currentUser && (
        <AuthModal
          onClose={() => setShowAuthModal(false)}
          onSignedIn={handleOtpSignedIn}
          onToast={showToast}
        />
      )}

      {amsComposeTarget && (
        <AmsComposeModal
          target={amsComposeTarget}
          currentUser={currentUser}
          onClose={() => setAmsComposeTarget(null)}
          onSent={() => {
            setAmsComposeTarget(null);
            refreshRail(currentUser);
            showToast(t('toast.amsSent'));
            setTimeout(() => maybePromptPush('ams'), 450);
          }}
          onToast={showToast}
        />
      )}

      {showUploadModal && (
        <UploadPhotoModal
          defaultEventId={uploadDefaultEvent?.id || (view.type === 'event' ? view.id : null)}
          defaultEvent={uploadDefaultEvent}
          currentUser={currentUser}
          onClose={() => {
            setShowUploadModal(false);
            setUploadDefaultEvent(null);
          }}
          onUploaded={(evId, count) => {
            setShowUploadModal(false);
            setUploadDefaultEvent(null);
            setEventRefreshKey((k) => k + 1);
            refreshRail(currentUser);
            showToast(`${count} ${t('common.photos')}!`);
            go({ type: 'event', id: evId });
            setTimeout(() => maybePromptPush('upload'), 600);
          }}
          onToast={showToast}
        />
      )}

      {/* FALLBACK IN-APP EMAIL CONFIRM MODAL FOR OLDER CROSS-DEVICE MAGIC LINKS */}
      {needMagicEmailConfirm && !currentUser && (
        <MagicEmailConfirmModal
          onSubmit={finishMagicSignIn}
          onCancel={() => {
            setNeedMagicEmailConfirm(false);
            window.history.replaceState({}, '', '/');
            setView({ type: 'home' });
          }}
          onToast={showToast}
        />
      )}

      {/* MANDATORY FIRST-TIME ONBOARDING MODAL (Blurs background until completed) */}
      <Suspense fallback={null}>
        {needsOnboarding && (
          <OnboardingModal
            currentUser={currentUser}
            onCompleted={(updated) => {
              setCurrentUser(updated);
              refreshRail(updated);
              showToast(`Wëllkomm op alex.lu, ${updated.displayName || updated.username}!`);
            }}
            onToast={showToast}
          />
        )}

        {pushPromptReason && (
          <PushPromptModal
            reason={pushPromptReason}
            onClose={dismissPushPrompt}
            onEnabled={() => {
              setPushPromptReason('');
              refreshPushState();
            }}
            onToast={showToast}
          />
        )}
      </Suspense>

      <PwaInstallBanner onToast={showToast} />

      {toast && <div className="ax-toast">{toast}</div>}
    </div>
  );
}

/* ============================================================================
   FRONTPAGE (35mm Contact Sheet + Live RTDB Shoutbox + Agenda + Presence + Charts)
   ============================================================================ */
function EditorialHomeView({
  ageFrom,
  ageTo,
  currentUser,
  staffRole,
  presence,
  shoutbox,
  onOpenEvent,
  onOpenPicture,
  onOpenUser,
  onOpenAgenda,
  onOpenSingles,
  onOpenTopSingleMobile,
  onOpenTopPicMobile,
  onOpenPhotoCharts,
  onOpenAdvent,
  onOpenUpload,
  onUserGoingChanged,
  onRequireLogin,
  onToast
}) {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [singleIdx, setSingleIdx] = useState(0);
  const [picIdx, setPicIdx] = useState(0);
  const [forumMsg, setForumMsg] = useState('');
  const [hypeBurst, setHypeBurst] = useState(null);
  const [goingBurst, setGoingBurst] = useState(null);

  const load = useCallback(async () => {
    setData(await fetchHomeData({ currentUser, ageFrom, ageTo }));
  }, [currentUser, ageFrom, ageTo]);

  useEffect(() => {
    load().catch((e) => console.error('Home load error:', e));
  }, [load]);

  async function refreshSneak(e) {
    e.stopPropagation();
    const next = await fetchRandomSneakPhoto().catch(() => null);
    if (next) setData((prev) => (prev ? { ...prev, sneakPhoto: next } : prev));
  }

  async function handlePostShout(e) {
    e.preventDefault();
    if (!currentUser) return onRequireLogin();
    if (!forumMsg.trim()) return;
    try {
      await postShout(currentUser, forumMsg);
      setForumMsg('');
    } catch (err) {
      onToast(err.message);
    }
  }

  async function handleToggleGoing(agendaId) {
    if (!currentUser) return onRequireLogin();
    const targetEv = (data?.upcoming || []).find((ev) => ev.id === agendaId);
    const willJoin = !targetEv?.going;
    const isSingle = Boolean(currentUser.isSingle);

    if (willJoin) {
      hapticPop();
      setGoingBurst({ id: agendaId, ts: Date.now() });
    }
    // Optimistically pop user's avatar straight into the attendee stack!
    setData((prev) =>
      prev
        ? {
            ...prev,
            upcoming: (prev.upcoming || []).map((ev) => {
              if (ev.id !== agendaId) return ev;
              const basePreview = (ev.attendeePreview || []).filter((a) => a.uid !== currentUser.uid);
              const nextPreview = willJoin
                ? [
                    {
                      uid: currentUser.uid,
                      username: currentUser.username,
                      avatarUrl: currentUser.avatarUrl,
                      isSingle,
                      _justJoined: true
                    },
                    ...basePreview
                  ].slice(0, 15)
                : basePreview;
              return {
                ...ev,
                going: willJoin,
                attendeeCount: Math.max(0, (ev.attendeeCount || 0) + (willJoin ? 1 : -1)),
                singlesCount: Math.max(0, (ev.singlesCount || 0) + (isSingle ? (willJoin ? 1 : -1) : 0)),
                attendeePreview: nextPreview
              };
            })
          }
        : prev
    );

    try {
      const res = await toggleAgendaGoing(agendaId, currentUser);
      if (Array.isArray(res.goingEventIds)) {
        onUserGoingChanged?.(res);
      }
      if (!res.going) {
        onToast(t('toast.goingNo'));
      }
    } catch (err) {
      onToast(err.message);
      load();
    }
  }

  if (!data) return <div className="ax-card"><div className="ax-card-body">{t('common.loading')}</div></div>;

  const menOnline = (presence.registered || []).filter((u) => u.gender === 'm');
  const womenOnline = (presence.registered || []).filter((u) => u.gender === 'f');
  const otherOnline = (presence.registered || []).filter((u) => u.gender !== 'm' && u.gender !== 'f');
  const onlineUidSet = presence.onlineUidSet || new Set();
  const spotlightSingle = data.singles[singleIdx % Math.max(1, data.singles.length)] || null;
  const topPics = data.topPics || [];
  const spotlightPic = topPics[picIdx % Math.max(1, topPics.length)] || null;

  const todayKey = dayKey(0);
  const tomorrowKey = dayKey(1);
  function getUpcomingBadge(ev) {
    const dk = ev?.dateKey || '';
    if (dk === todayKey) return t('home.tonight');
    if (dk === tomorrowKey) return t('home.tomorrow');
    return `${t('home.upcoming')} · ${formatCoolDate(dk || tsToIso(ev?.eventDate))}`;
  }

  return (
    <div>
      {/* 1. COMPACT 35MM HERO CONTACT SHEET */}
      <section className="ax-film-strip">
        {data.sneakPhoto ? (
          <div className="ax-hero-photo" onClick={() => onOpenPicture(data.sneakPhoto.id)}>
            <img src={data.sneakPhoto.imgUrl} alt={data.sneakPhoto.caption || data.sneakPhoto.eventName} />
            <div className="ax-hero-overlay">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span
                  className="mono"
                  style={{
                    background: data.sneakPhoto._isLatest ? 'var(--crimson)' : 'rgba(17,17,20,0.82)',
                    color: data.sneakPhoto._isLatest ? '#ffffff' : '#f59e0b',
                    padding: '3px 9px',
                    borderRadius: 99,
                    fontSize: 10.5,
                    fontWeight: 700
                  }}
                >
                  {data.sneakPhoto._isLatest ? 'NEW' : 'SNEAK'} // PHOTO #{String(data.sneakPhoto.seq || 1).padStart(3, '0')}
                </span>
                <button className="ax-btn ax-btn-ghost-dark ax-btn-sm" onClick={refreshSneak} title={t('home.otherPhoto')}>
                  <RefreshCw size={12} /> {t('home.otherPhoto')}
                </button>
              </div>
              <div>
                <div className="mono" style={{ fontSize: 10, color: '#e4e4e7', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                  {data.sneakPhoto.locationName} · {formatCoolDate(data.sneakPhoto.dateKey || tsToIso(data.sneakPhoto.eventDate))}
                </div>
                <h1 style={{ fontSize: 19, color: '#fff', marginTop: 1, lineHeight: 1.15 }}>{data.sneakPhoto.eventName}</h1>
                {data.sneakPhoto.caption && (
                  <p style={{ margin: '2px 0 0', fontSize: 11.5, color: '#d4d4d8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {data.sneakPhoto.caption}
                  </p>
                )}
              </div>
            </div>
          </div>
        ) : data.featuredUpcoming ? (
          <div className="ax-hero-photo" onClick={() => onOpenEvent(data.featuredUpcoming.id)}>
            <img
              src={data.featuredUpcoming.thumbUrl || '/assets/events/club-melusina.jpg'}
              alt={data.featuredUpcoming.name}
            />
            <div className="ax-hero-overlay">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span className="mono" style={{ background: 'var(--crimson)', color: '#ffffff', padding: '3px 9px', borderRadius: 99, fontSize: 10.5, fontWeight: 700 }}>
                  {t('home.nextUp')} // {getUpcomingBadge(data.featuredUpcoming)}
                </span>
                <button
                  type="button"
                  className="ax-btn ax-btn-crimson ax-btn-sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenUpload?.();
                  }}
                >
                  <Upload size={12} /> {t('home.uploadFirstPhoto')}
                </button>
              </div>
              <div>
                <div className="mono" style={{ fontSize: 10, color: '#e4e4e7', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                  {data.featuredUpcoming.locationName} · {formatCoolDate(data.featuredUpcoming.dateKey || tsToIso(data.featuredUpcoming.eventDate))}
                </div>
                <h1 style={{ fontSize: 19, color: '#fff', marginTop: 1, lineHeight: 1.15 }}>{data.featuredUpcoming.name}</h1>
                <p style={{ margin: '2px 0 0', fontSize: 11.5, color: '#d4d4d8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {t('home.beFirstPrompt')}
                </p>
              </div>
            </div>
          </div>
        ) : null}

        <div className="ax-hero-events">
          {data.events.slice(0, 4).map((ev) => {
            const hasPics = Number(ev.pictureCount || 0) > 0;
            return (
              <div key={ev.id} className="ax-mini-event" onClick={() => onOpenEvent(ev.id)}>
                <img src={ev.thumbUrl || '/assets/events/club-melusina.jpg'} alt={ev.name} />
                <div className="ax-mini-event-ov">
                  {hasPics ? (
                    <span className="mono" style={{ fontSize: 9, color: '#f59e0b', fontWeight: 700 }}>
                      {ev.pictureCount} {t('common.photos').toUpperCase()}
                    </span>
                  ) : (
                    <span
                      className="mono"
                      style={{
                        fontSize: 9,
                        color: ev.dateKey === todayKey ? '#ff6b70' : '#e4e4e7',
                        fontWeight: 700,
                        letterSpacing: '0.04em'
                      }}
                    >
                      {getUpcomingBadge(ev)}
                    </span>
                  )}
                  <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 12.5, lineHeight: 1.15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {ev.name}
                  </div>
                  <div style={{ fontSize: 10.5, color: '#d4d4d8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{ev.locationName}</div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 1B. ADVENTSFILM 2026 TEASER BANNER */}
      <AdventTeaserCard onOpenAdvent={onOpenAdvent} />

      {/* 2. EDITORIAL BENTO SPLIT */}
      <div className="ax-bento-main ax-home-bento">
        {/* LEFT: LIVE SHOUTBOX + WEEKEND AGENDA */}
        <div className="ax-home-bento-col">
          <div className="ax-card ax-home-card-shoutbox">
            <div className="ax-card-head">
              <div>
                <span className="ax-section-eyebrow">Live Stream</span>
                <h2 className="ax-card-title">Shoutbox</h2>
              </div>
              <span className="mono" style={{ fontSize: 11, color: 'var(--live-green)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span className="ax-live-dot" /> LIVE
              </span>
            </div>
            <div className="ax-card-body">
              <form onSubmit={handlePostShout} style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                <input
                  className="ax-input"
                  value={forumMsg}
                  onChange={(e) => setForumMsg(e.target.value)}
                  placeholder={currentUser ? t('home.shoutPlaceholder') : t('home.shoutLoginPlaceholder')}
                />
                <button className="ax-btn ax-btn-crimson">
                  <Send size={13} /> {t('common.post')}
                </button>
              </form>

              {shoutbox.map((row) => {
                const hypeMap = row.hypes && typeof row.hypes === 'object' ? row.hypes : {};
                const hypeCount = Object.keys(hypeMap).length;
                const isHyped = Boolean(currentUser?.uid && hypeMap[currentUser.uid]);
                return (
                  <div key={row.idpost} className="ax-shout-row">
                    <UserAvatar
                      uid={row.uid}
                      fallback={row.avatarUrl}
                      gender={row.gender}
                      alt={row.username}
                      onClick={() => onOpenUser(row.uid)}
                      style={{ width: 30, height: 30, borderRadius: '50%', objectFit: 'cover', cursor: 'pointer', flexShrink: 0 }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <a onClick={() => onOpenUser(row.uid)}>
                          <UserName uid={row.uid} fallback={row.username} />
                        </a>
                        <span className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>
                          {row.age}{row.gender === 'f' ? '♀' : row.gender === 'm' ? '♂' : ''}
                        </span>
                        {row.isSingle && (
                          <span className="ax-tag-pill ax-tag-single" style={{ fontSize: 9, padding: '1px 6px' }}>{t('common.single')}</span>
                        )}
                        <span className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)', marginLeft: 'auto' }}>
                          {formatTimestamp(tsToIso(row.createdAt))}
                        </span>
                        {staffRole?.isModerator && (
                          <button
                            type="button"
                            className="ax-mod-inline-btn"
                            onClick={async () => {
                              try {
                                await modDeleteShout(row.idpost);
                                onToast(t('admin.modDeleted'));
                              } catch (err) {
                                onToast(err.message);
                              }
                            }}
                            title="Mod: Delete shout"
                          >
                            <Trash2 size={10} />
                          </button>
                        )}
                      </div>
                      <div className="ax-shout-msg-row">
                        <div className="ax-shout-msg-text">{row.message}</div>
                        <button
                          type="button"
                          className={`ax-hype-btn ax-burst-host ${isHyped ? 'active' : ''}`}
                          onClick={async () => {
                            if (!currentUser) return onRequireLogin();
                            if (!isHyped) {
                              hapticPop();
                              setHypeBurst({ id: row.idpost, ts: Date.now() });
                            }
                            try {
                              await toggleShoutHype(row.idpost, isHyped, currentUser);
                            } catch (err) {
                              onToast(err.message);
                            }
                          }}
                          title="Hype"
                        >
                          {hypeBurst?.id === row.idpost && (
                            <span key={hypeBurst.ts} className="ax-mini-burst" aria-hidden="true">🔥</span>
                          )}
                          <span>🔥</span>
                          <span>{hypeCount > 0 ? hypeCount : 'Hype'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Weekend Agenda */}
          <div className="ax-card ax-home-card-agenda">
            <div className="ax-card-head">
              <div>
                <span className="ax-section-eyebrow">{t('home.weekendAgenda')}</span>
                <h2 className="ax-card-title">{t('home.whoGoingOut')}</h2>
              </div>
              <button className="ax-btn ax-btn-outline ax-btn-sm" onClick={onOpenAgenda}>
                {t('home.allAgenda').replace(/\s*→$/, '')} <ArrowRight size={13} />
              </button>
            </div>
            <div className="ax-card-body" style={{ padding: '4px 13px' }}>
              {data.upcoming.map((ev) => (
                <div key={ev.id} className="ax-home-agenda-row">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
                    <img src={ev.flyerUrl || '/assets/events/club-melusina.jpg'} alt={ev.title} className="ax-home-agenda-thumb" />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="ax-home-agenda-title">{ev.title}</div>
                      <div className="mono ax-home-agenda-meta">
                        {formatCoolDate(ev.dateKey || tsToIso(ev.startAt))} ·{' '}
                        <span className="ax-desktop-only-inline">{ev.where}</span>
                        <span className="ax-mobile-only-inline">{shortVenueName(ev.where)}</span>
                      </div>
                      <div className="ax-home-agenda-counts">
                        <strong>{ev.attendeeCount || 0}</strong> {t('home.going')} ·{' '}
                        <span style={{ color: 'var(--crimson)', fontWeight: 700 }}>{ev.singlesCount || 0} {t('nav.singles')} ♥</span>
                      </div>
                      {(ev.attendeePreview || []).length > 0 && (
                        <div className="ax-going-avatar-stack">
                          {(ev.attendeePreview || []).slice(0, 6).map((a) => (
                            <button
                              key={a.uid}
                              type="button"
                              className={`ax-going-avatar-item ${a.isSingle ? 'is-single' : ''} ${a._justJoined ? 'is-pop-in' : ''}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenUser(a.uid);
                              }}
                              title={a.username}
                            >
                              <UserAvatar uid={a.uid} fallback={a.avatarUrl} alt={a.username} />
                            </button>
                          ))}
                          {(ev.attendeeCount || 0) > 6 && (
                            <span className="ax-going-avatar-more mono">+{(ev.attendeeCount || 0) - 6}</span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  <button
                    className={`ax-btn ax-btn-sm ax-home-agenda-btn ax-burst-host ${ev.going ? 'ax-btn-crimson' : 'ax-btn-outline'}`}
                    onClick={() => handleToggleGoing(ev.id)}
                  >
                    {goingBurst?.id === ev.id && (
                      <span key={goingBurst.ts} className="ax-mini-burst" aria-hidden="true">🎉</span>
                    )}
                    {ev.going ? t('home.goingYes') : t('home.goingAdd')}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: LIVE PRESENCE + TOP SINGLE + TOP NIGHTLIFE PIC */}
        <div className="ax-home-bento-col">
          <div className="ax-card dark ax-home-card-presence">
            <div className="ax-card-head">
              <div>
                <span className="ax-section-eyebrow" style={{ color: '#22c55e' }}>Live Presence</span>
                <h3 className="ax-card-title" style={{ color: '#fff' }}>{t('home.nowOnSite')}</h3>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 3 }}>
                <div className="ax-presence-pill" title={`${presence.registeredCount} · ${presence.anonymousCount}`}>
                  <span className="ax-live-dot" />
                  <span>{presence.totalCount} online</span>
                </div>
                <span className="mono" style={{ fontSize: 10, color: '#a1a1aa' }}>
                  {presence.registeredCount} Member · {presence.anonymousCount} Anon
                </span>
              </div>
            </div>
            <div className="ax-card-body">
              {presence.registeredCount === 0 ? (
                <div style={{ color: '#a1a1aa', fontSize: 12.5 }}>
                  {t('home.anonOnly')}
                </div>
              ) : (
                <div>
                  <div className="ax-presence-split">
                    <div>
                      <div className="ax-presence-col-label">
                        <span>♂ {t('home.menUpper')}</span>
                        <span style={{ color: '#e4e4e7' }}>({menOnline.length})</span>
                      </div>
                      {menOnline.length === 0 ? (
                        <span style={{ color: '#52525b', fontSize: 12 }}>—</span>
                      ) : (
                        <div className="ax-presence-circles">
                          {menOnline.map((u) => (
                            <button
                              key={u.uid}
                              type="button"
                              className="ax-presence-avatar-btn"
                              onClick={() => onOpenUser(u.uid)}
                              title={`${u.username} · ${formatOnlineDuration(u.connectedAt) || '1m'} online`}
                            >
                              <UserAvatar uid={u.uid} fallback={u.avatarUrl} alt={u.username} />
                              <span className="ax-presence-avatar-dot" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div style={{ borderLeft: '1px solid #27272a', paddingLeft: 12 }}>
                      <div className="ax-presence-col-label">
                        <span>♀ {t('home.womenUpper')}</span>
                        <span style={{ color: '#e4e4e7' }}>({womenOnline.length})</span>
                      </div>
                      {womenOnline.length === 0 ? (
                        <span style={{ color: '#52525b', fontSize: 12 }}>—</span>
                      ) : (
                        <div className="ax-presence-circles">
                          {womenOnline.map((u) => (
                            <button
                              key={u.uid}
                              type="button"
                              className="ax-presence-avatar-btn"
                              onClick={() => onOpenUser(u.uid)}
                              title={`${u.username} · ${formatOnlineDuration(u.connectedAt) || '1m'} online`}
                            >
                              <UserAvatar uid={u.uid} fallback={u.avatarUrl} alt={u.username} />
                              <span className="ax-presence-avatar-dot" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {otherOnline.length > 0 && (
                    <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid #27272a' }}>
                      <div className="ax-presence-col-label">
                        <span>{t('home.otherUpper')}</span>
                        <span style={{ color: '#e4e4e7' }}>({otherOnline.length})</span>
                      </div>
                      <div className="ax-presence-circles">
                        {otherOnline.map((u) => (
                          <button
                            key={u.uid}
                            type="button"
                            className="ax-presence-avatar-btn"
                            onClick={() => onOpenUser(u.uid)}
                            title={`${u.username} · ${formatOnlineDuration(u.connectedAt) || '1m'} online`}
                          >
                            <UserAvatar uid={u.uid} fallback={u.avatarUrl} alt={u.username} />
                            <span className="ax-presence-avatar-dot" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {spotlightSingle && (
            <div className="ax-card ax-home-card-top-single">
              <div className="ax-card-head">
                <div>
                  <span className="ax-section-eyebrow">7-Day Rolling Charts</span>
                  <h3 className="ax-card-title">{t('home.topSingle')}</h3>
                </div>
                <button className="ax-btn ax-btn-outline ax-btn-sm" onClick={() => setSingleIdx((i) => i + 1)}>
                  {t('common.next')}
                </button>
              </div>
              <div className="ax-card-body">
                <UserCard
                  user={spotlightSingle}
                  onlineUidSet={onlineUidSet}
                  onOpenUser={(uid) => {
                    if (typeof window !== 'undefined' && window.innerWidth <= 680 && onOpenTopSingleMobile) {
                      onOpenTopSingleMobile(uid);
                    } else {
                      onOpenUser(uid);
                    }
                  }}
                  rank={(singleIdx % data.singles.length) + 1}
                />
                <button className="ax-btn ax-btn-outline ax-btn-sm" style={{ width: '100%', marginTop: 8 }} onClick={onOpenSingles}>
                  <Heart size={13} color="var(--crimson)" /> {t('home.singlesWeekend')}
                </button>
              </div>
            </div>
          )}

          {spotlightPic && (
            <div className="ax-card ax-home-card-top-pic">
              <div className="ax-card-head">
                <div>
                  <span className="ax-section-eyebrow">7-Day Rolling Charts</span>
                  <h3 className="ax-card-title">{t('home.topNightlifePic')}</h3>
                </div>
                <button className="ax-btn ax-btn-outline ax-btn-sm" onClick={() => setPicIdx((i) => i + 1)}>
                  {t('common.next')}
                </button>
              </div>
              <div className="ax-card-body">
                <div
                  className="ax-photo-tile"
                  onClick={() => {
                    if (typeof window !== 'undefined' && window.innerWidth <= 680 && onOpenTopPicMobile) {
                      onOpenTopPicMobile(spotlightPic.id);
                    } else {
                      onOpenPicture(spotlightPic.id);
                    }
                  }}
                >
                  <div className="ax-photo-tile-img">
                    <img src={spotlightPic.thumbUrl || spotlightPic.imgUrl} alt={spotlightPic.caption || spotlightPic.eventName} />
                    <span className="mono" style={{ position: 'absolute', top: 8, left: 8, background: 'var(--crimson)', color: '#fff', fontSize: 10.5, fontWeight: 700, padding: '2px 8px', borderRadius: 99 }}>
                      #{(picIdx % topPics.length) + 1}
                    </span>
                    <span className="mono" style={{ position: 'absolute', bottom: 8, right: 8, background: 'rgba(17,17,20,0.82)', color: '#f59e0b', fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 99 }}>
                      {spotlightPic.rollingViews} {t('home.clicks7d')}
                    </span>
                  </div>
                  <div style={{ padding: '9px 11px' }}>
                    <div style={{ fontWeight: 700, fontSize: 13.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {spotlightPic.eventName}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 3, fontSize: 11.5, color: 'var(--ink-secondary)' }}>
                      <span>{spotlightPic.locationName}</span>
                      <VibeStats top={spotlightPic.likesTop} cool={spotlightPic.likesCool} love={spotlightPic.likesLove} />
                    </div>
                  </div>
                </div>
                <button className="ax-btn ax-btn-outline ax-btn-sm" style={{ width: '100%', marginTop: 8 }} onClick={onOpenPhotoCharts}>
                  <TrendingUp size={13} color="var(--live-green)" /> {t('home.allPhotoCharts')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   NIGHTLIFE EVENTS & VENUE NIGHTS DIRECTORY
   ============================================================================ */
function NightlifeView({ initialCat, onOpenEvent, onOpenUpload }) {
  const { t } = useI18n();
  const [cat, setCat] = useState(initialCat || 0);
  const [venueFilter, setVenueFilter] = useState('');
  const [events, setEvents] = useState([]);
  const [locations, setLocations] = useState([]);

  useEffect(() => {
    fetchEvents(cat, { onlyWithPictures: true }).then(setEvents).catch(() => {});
  }, [cat]);

  useEffect(() => {
    fetchLocations().then(setLocations).catch(() => {});
  }, []);

  const visibleEvents = venueFilter
    ? events.filter((ev) => ev.locationId === venueFilter || (ev.locationName || '').toLowerCase() === venueFilter.toLowerCase())
    : events;

  // Put venues that currently have galleries first in the filter dropdown
  const activeLocIds = new Set(events.map((e) => e.locationId));
  const sortedLocations = [...locations].sort((a, b) => {
    const aHas = activeLocIds.has(a.id) ? 0 : 1;
    const bHas = activeLocIds.has(b.id) ? 0 : 1;
    if (aHas !== bHas) return aHas - bHas;
    return (a.name || '').localeCompare(b.name || '');
  });

  return (
    <div className="ax-card">
      <div className="ax-card-head">
        <div>
          <span className="ax-section-eyebrow">{t('nightlife.eyebrow')}</span>
          <h2 className="ax-card-title">
            {t('nightlife.title')}
            <span className={`ax-count-badge ${visibleEvents.length === 0 ? 'is-zero' : ''}`}>{visibleEvents.length}</span>
          </h2>
        </div>
        <button className="ax-btn ax-btn-crimson ax-btn-sm ax-desktop-only-btn" onClick={onOpenUpload}>
          <Upload size={13} /> {t('nightlife.uploadBtn')}
        </button>
      </div>
      <div className="ax-card-body">
        <div className="ax-filter-toolbar">
          <div className="ax-pill-group">
            <button className={`ax-pill-tab ${cat === 0 ? 'active' : ''}`} onClick={() => setCat(0)}>{t('common.all')}</button>
            {Object.entries(CATEGORIES).map(([id, label]) => (
              <button key={id} className={`ax-pill-tab ${cat === Number(id) ? 'active' : ''}`} onClick={() => setCat(Number(id))}>
                {t(`cat.${id}`) || label}
              </button>
            ))}
          </div>

          <select
            className="ax-select ax-filter-select"
            value={venueFilter}
            onChange={(e) => setVenueFilter(e.target.value)}
          >
            <option value="">📍 {t('nightlife.allVenues')} ({locations.length})</option>
            {sortedLocations.map((l) => (
              <option key={l.id} value={l.id}>
                {activeLocIds.has(l.id) ? '● ' : ''}{l.name}
              </option>
            ))}
          </select>
        </div>

        {visibleEvents.length === 0 ? (
          <div style={{ padding: 28, textAlign: 'center', color: 'var(--ink-muted)' }}>
            <div style={{ marginBottom: 10 }}>{t('nightlife.empty')}</div>
            <button className="ax-btn ax-btn-crimson ax-btn-sm" onClick={onOpenUpload}>
              <Upload size={13} /> {t('nightlife.firstUpload')}
            </button>
          </div>
        ) : (
          <div className="ax-photo-grid">
            {visibleEvents.map((ev) => (
              <div key={ev.id} className="ax-photo-tile" onClick={() => onOpenEvent(ev.id)}>
                <div className="ax-photo-tile-img">
                  <img src={ev.thumbUrl || '/assets/events/club-melusina.jpg'} alt={ev.title} />
                  {ev.sourceName === 'venue-night' && (
                    <span className="mono" style={{ position: 'absolute', top: 8, left: 8, background: 'rgba(17,17,20,0.82)', color: '#ffffff', fontSize: 9.5, fontWeight: 700, padding: '2px 7px', borderRadius: 99 }}>
                      📍 {t('nightlife.venueNightBadge')}
                    </span>
                  )}
                  <span className="mono" style={{ position: 'absolute', bottom: 8, right: 8, background: 'rgba(17,17,20,0.85)', color: '#f59e0b', fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 99 }}>
                    {ev.pictureCount || 0} {t('common.photos').toUpperCase()}
                  </span>
                </div>
                <div style={{ padding: '10px 12px' }}>
                  <div className="mono" style={{ fontSize: 10, color: 'var(--crimson)', fontWeight: 700, textTransform: 'uppercase' }}>
                    {ev.categoryId ? t(`cat.${ev.categoryId}`) : ev.categoryLabel} · {formatCoolDate(ev.dateKey || tsToIso(ev.eventDate))}
                  </div>
                  <h3 style={{ fontSize: 15, marginTop: 2 }}>{ev.name}</h3>
                  <div style={{ fontSize: 12, color: 'var(--ink-secondary)', marginTop: 1 }}>{ev.locationName}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
   EVENT GALLERY VIEW
   ============================================================================ */
function EventGalleryView({ eventId, refreshKey = 0, staffRole, onOpenPicture, onOpenUser, onBack, onUploadHere, onToast }) {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const loadGallery = useCallback(() => {
    setError('');
    fetchEventDetail(eventId)
      .then(setData)
      .catch((err) => setError(err?.message || 'Event not found.'));
  }, [eventId]);

  useEffect(() => {
    setData(null);
    loadGallery();
  }, [loadGallery, refreshKey]);

  if (error) {
    return (
      <div className="ax-card">
        <div className="ax-card-body" style={{ padding: 28, textAlign: 'center' }}>
          <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 6 }}>{error}</div>
          <p style={{ color: 'var(--ink-muted)', margin: '0 0 14px', fontSize: 12.5 }}>
            {t('gallery.notFoundSub')}
          </p>
          <button className="ax-btn ax-btn-crimson ax-btn-sm" onClick={onBack}>
            {t('gallery.viewAllEvents')}
          </button>
        </div>
      </div>
    );
  }

  if (!data) return <div className="ax-card"><div className="ax-card-body">{t('common.loading')}</div></div>;
  const { event, pictures, contributors } = data;

  return (
    <div className="ax-card">
      <div className="ax-card-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
          {event.thumbUrl && (
            <img
              src={event.thumbUrl}
              alt={event.name}
              style={{ width: 58, height: 58, borderRadius: 8, objectFit: 'cover', border: '1px solid var(--border)', flexShrink: 0 }}
            />
          )}
          <div style={{ minWidth: 0 }}>
            <span className="ax-section-eyebrow">{event.categoryId ? t(`cat.${event.categoryId}`) : event.categoryLabel} · {formatCoolDate(event.dateKey || tsToIso(event.eventDate))}</span>
            <h2 className="ax-card-title">{event.title}</h2>
            {contributors.length > 0 && (
              <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 3 }}>
                {t('gallery.photosBy')}{' '}
                {contributors.map((c, i) => (
                  <React.Fragment key={c.uid}>
                    {i > 0 ? ', ' : ''}
                    <a onClick={() => onOpenUser(c.uid)}>
                      <UserName uid={c.uid} fallback={c.username} />
                    </a>
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="ax-btn ax-btn-crimson ax-btn-sm" onClick={() => onUploadHere(event)}><Upload size={13} /> {t('gallery.addPhotos')}</button>
          <button className="ax-btn ax-btn-outline ax-btn-sm" onClick={onBack}>{t('gallery.allEvents')}</button>
        </div>
      </div>
      <div className="ax-card-body">
        {pictures.length === 0 ? (
          <div style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--ink-muted)' }}>
            <Camera size={28} style={{ opacity: 0.45, marginBottom: 8 }} />
            <div style={{ fontWeight: 700, color: 'var(--ink)', fontSize: 14, marginBottom: 4 }}>
              {t('gallery.emptyTitle')}
            </div>
            <div style={{ fontSize: 12.5, marginBottom: 14 }}>
              {t('gallery.emptySub')}
            </div>
            <button className="ax-btn ax-btn-crimson ax-btn-sm" onClick={() => onUploadHere(event)}>
              <Upload size={13} /> {t('nightlife.firstUpload')}
            </button>
          </div>
        ) : (
          <div className="ax-photo-grid">
            {pictures.map((p) => (
              <div key={p.id} className="ax-photo-tile" onClick={() => onOpenPicture(p.id)}>
                <div className="ax-photo-tile-img">
                  <img src={p.thumbUrl || p.imgUrl} alt={p.caption} />
                  <span className="mono" style={{ position: 'absolute', top: 8, left: 8, background: 'rgba(17,17,20,0.8)', color: '#fff', fontSize: 10, padding: '2px 7px', borderRadius: 99 }}>
                    {p.takenTime || '01:00'}
                  </span>
                  {staffRole?.isModerator && (
                    <button
                      type="button"
                      className="ax-mod-tile-del"
                      onClick={async (e) => {
                        e.stopPropagation();
                        try {
                          await modDeletePicture(p.id);
                          onToast?.(t('admin.modDeleted'));
                          loadGallery();
                        } catch (err) {
                          onToast?.(err.message);
                        }
                      }}
                      title={t('admin.deletePhotoPerm')}
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
                <div style={{ padding: '9px 11px' }}>
                  <div style={{ fontWeight: 600, fontSize: 12.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {p.caption || `Frame #${p.seq || p.id}`}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 5, fontSize: 11, color: 'var(--ink-muted)' }}>
                    <span className="mono">{p.rollingViews} {t('home.clicks7d')}</span>
                    <VibeStats top={p.likesTop} cool={p.likesCool} love={p.likesLove} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
   ROLLING CHARTS VIEW (3 Deeg / 7 Deeg / 14 Deeg — Fotoen, Bewunner, Singles)
   ============================================================================ */
function ChartsView({
  initialTab,
  initialItemId,
  ageFrom,
  ageTo,
  currentUser,
  onlineUidSet,
  onChangeTab,
  onOpenPicture,
  onOpenEvent,
  onOpenUser,
  onComposeAms,
  onRequireLogin,
  onToast
}) {
  const { t } = useI18n();
  const safeInitialTab = initialTab === 'top' ? 'pictures' : initialTab || 'pictures';
  const [tab, setTab] = useState(safeInitialTab);
  const [days, setDays] = useState(7);
  const [pictures, setPictures] = useState([]);
  const [users, setUsers] = useState([]);
  const [mobileMode, setMobileMode] = useState('deck'); // 'deck' | 'grid'

  useEffect(() => {
    setTab(initialTab === 'top' ? 'pictures' : initialTab || 'pictures');
  }, [initialTab]);

  useEffect(() => {
    fetchCharts({ tab, days, ageFrom, ageTo })
      .then((res) => {
        setPictures(res.pictures);
        setUsers(res.users);
      })
      .catch(() => {});
  }, [tab, days, ageFrom, ageTo]);

  const isPeopleTab = tab === 'users' || tab === 'singles';

  return (
    <div className={`ax-card ax-charts-card ${mobileMode === 'deck' ? 'is-mobile-deck' : ''}`}>
      <div className="ax-card-head ax-charts-head">
        <div className="ax-charts-title-row">
          <div className="ax-charts-title-wrap">
            <span className="ax-section-eyebrow">{t('charts.eyebrow')}</span>
            <h2 className="ax-card-title">
              <span className="ax-desktop-only-inline">{t('charts.title', { days })}</span>
              <span className="ax-mobile-only-inline">{t('charts.shortTitle')}</span>
            </h2>
          </div>

          <div className="ax-charts-controls">
            <div className="ax-chip-group" role="group" aria-label="Timeframe">
              {[3, 7, 14].map((d) => (
                <button key={d} type="button" className={`ax-chip-btn ${days === d ? 'active' : ''}`} onClick={() => setDays(d)}>
                  <span className="ax-desktop-only-inline">{t('charts.days', { days: d })}</span>
                  <span className="ax-mobile-only-inline">{t('charts.daysShort', { days: d })}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              className="ax-singles-mode-btn"
              onClick={() => setMobileMode((m) => (m === 'deck' ? 'grid' : 'deck'))}
              title={mobileMode === 'deck' ? 'Grid view' : 'Swipe view'}
              aria-label={mobileMode === 'deck' ? 'Grid view' : 'Swipe view'}
            >
              {mobileMode === 'deck' ? <LayoutGrid size={15} /> : <Layers size={15} />}
            </button>
          </div>
        </div>

        <div className="ax-pill-group">
          <button className={`ax-pill-tab ${tab === 'pictures' ? 'active' : ''}`} onClick={() => onChangeTab('pictures')}>{t('nav.chartsPhotos')}</button>
          <button className={`ax-pill-tab ${tab === 'users' ? 'active' : ''}`} onClick={() => onChangeTab('users')}>{t('nav.chartsMembers')}</button>
          <button className={`ax-pill-tab ${tab === 'singles' ? 'active' : ''}`} onClick={() => onChangeTab('singles')}>{t('nav.singles')}</button>
        </div>
      </div>

      <div className="ax-card-body ax-charts-body">
        {/* Mobile immersive swipe-to-flip decks for Top Members, Top Singles, and Top Photos */}
        {mobileMode === 'deck' && (
          <div className="ax-singles-mobile-deck-wrap">
            {isPeopleTab ? (
              <SinglesSwipeDeck
                users={users}
                filterKey={`${tab}:${days}:${ageFrom}:${ageTo}`}
                initialUid={initialItemId}
                showRank
                currentUser={currentUser}
                onlineUidSet={onlineUidSet}
                onOpenUser={onOpenUser}
                onComposeAms={onComposeAms}
                onRequireLogin={onRequireLogin}
                onToast={onToast}
              />
            ) : (
              <PhotosSwipeDeck
                photos={pictures}
                days={days}
                filterKey={`pictures:${days}`}
                initialPicId={initialItemId}
                currentUser={currentUser}
                onOpenPicture={onOpenPicture}
                onOpenEvent={onOpenEvent}
                onOpenUser={onOpenUser}
                onRequireLogin={onRequireLogin}
                onToast={onToast}
              />
            )}
          </div>
        )}

        {/* Classic grid (always shown on desktop; optional toggle on mobile) */}
        <div className={mobileMode === 'deck' ? 'ax-singles-desktop-grid-wrap' : ''}>
          {isPeopleTab ? (
            <div className="ax-user-grid">
              {users.map((u, idx) => (
                <UserCard key={u.uid} user={u} onlineUidSet={onlineUidSet} rank={idx + 1} onOpenUser={onOpenUser} />
              ))}
            </div>
          ) : (
            <div className="ax-photo-grid">
              {pictures.map((p, idx) => (
                <div key={p.id} className="ax-photo-tile" onClick={() => onOpenPicture(p.id)}>
                  <div className="ax-photo-tile-img">
                    <img src={p.thumbUrl || p.imgUrl} alt={p.caption} />
                    <span className="mono" style={{ position: 'absolute', top: 8, left: 8, background: 'var(--crimson)', color: '#fff', fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 99 }}>
                      #{idx + 1}
                    </span>
                  </div>
                  <div style={{ padding: '9px 11px' }}>
                    <div style={{ fontWeight: 700, fontSize: 13.5 }}>{p.eventName}</div>
                    <div style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>{p.locationName}</div>
                    <div className="mono" style={{ fontSize: 10.5, color: '#15803d', fontWeight: 700, marginTop: 4 }}>
                      {p.rollingViews} ({days}d) · {p.viewsTotal || 0} total
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   AGENDA (Chronologically Indexed — populated via backend cron)
   ============================================================================ */
function AgendaView({ currentUser, onOpenUser, onOpenGallery, onUserGoingChanged, onRequireLogin, onToast }) {
  const { t } = useI18n();
  const [items, setItems] = useState([]);
  const [goingBurst, setGoingBurst] = useState(null);

  const load = useCallback(async () => {
    setItems(await fetchAgenda(currentUser));
  }, [currentUser]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  async function handleToggle(agendaId) {
    if (!currentUser) return onRequireLogin();
    const targetEv = items.find((ev) => ev.id === agendaId);
    const willJoin = !targetEv?.going;
    const isSingle = Boolean(currentUser.isSingle);

    if (willJoin) {
      hapticPop();
      setGoingBurst({ id: agendaId, ts: Date.now() });
    }
    setItems((prev) =>
      prev.map((ev) => {
        if (ev.id !== agendaId) return ev;
        const basePreview = (ev.attendeePreview || []).filter((a) => a.uid !== currentUser.uid);
        const nextPreview = willJoin
          ? [
              {
                uid: currentUser.uid,
                username: currentUser.username,
                avatarUrl: currentUser.avatarUrl,
                isSingle,
                _justJoined: true
              },
              ...basePreview
            ].slice(0, 15)
          : basePreview;
        return {
          ...ev,
          going: willJoin,
          attendeeCount: Math.max(0, (ev.attendeeCount || 0) + (willJoin ? 1 : -1)),
          singlesCount: Math.max(0, (ev.singlesCount || 0) + (isSingle ? (willJoin ? 1 : -1) : 0)),
          attendeePreview: nextPreview
        };
      })
    );

    try {
      const res = await toggleAgendaGoing(agendaId, currentUser);
      if (Array.isArray(res.goingEventIds)) {
        onUserGoingChanged?.(res);
      }
      if (!res.going) {
        onToast(t('toast.goingNo'));
      }
    } catch (e) {
      onToast(e.message);
      load();
    }
  }

  return (
    <div className="ax-card">
      <div className="ax-card-head">
        <div>
          <span className="ax-section-eyebrow">{t('home.upcomingNights')}</span>
          <h2 className="ax-card-title">{t('agenda.title')}</h2>
        </div>
      </div>
      <div className="ax-card-body" style={{ padding: '6px 14px' }}>
        {items.map((ev) => {
          const cleanDesc = cleanAgendaDescription(ev.description);
          return (
            <div key={ev.id} className="ax-agenda-item">
              <div className="ax-agenda-top">
                <img src={ev.flyerUrl || '/assets/events/club-melusina.jpg'} alt={ev.title} className="ax-agenda-thumb" />
                <div className="ax-agenda-main">
                  <div className="mono ax-agenda-date">
                    {formatCoolDate(ev.dateKey || tsToIso(ev.startAt))}
                    {ev.sourceName && (
                      <span className="ax-desktop-only-inline"> · VIA {ev.sourceName.toUpperCase()}</span>
                    )}
                  </div>
                  <h3 className="ax-agenda-title">{ev.title}</h3>
                  <div className="ax-agenda-where">
                    <span className="ax-desktop-only-inline">
                      {ev.where} {ev.music ? `· ${ev.music}` : ''}
                    </span>
                    <span className="ax-mobile-only-inline">
                      {shortVenueName(ev.where)}
                    </span>
                  </div>
                  {cleanDesc && (
                    <p className="ax-agenda-desc">{cleanDesc}</p>
                  )}

                  <div className="ax-agenda-going-row">
                    <span className="ax-agenda-going-count">
                      {ev.attendeeCount || 0} {t('home.going')} · <span style={{ color: 'var(--crimson)' }}>{ev.singlesCount || 0} {t('nav.singles')} ♥</span>
                    </span>
                    {(ev.attendeePreview || []).length > 0 && (
                      <div className="ax-going-avatar-stack" style={{ marginTop: 0 }}>
                        {(ev.attendeePreview || []).slice(0, 8).map((a) => (
                          <button
                            key={a.uid}
                            type="button"
                            className={`ax-going-avatar-item ${a.isSingle ? 'is-single' : ''} ${a._justJoined ? 'is-pop-in' : ''}`}
                            onClick={() => onOpenUser(a.uid)}
                            title={`${a.username}${a.isSingle ? ' ♥' : ''}`}
                          >
                            <UserAvatar uid={a.uid} fallback={a.avatarUrl} alt={a.username} />
                          </button>
                        ))}
                        {(ev.attendeeCount || 0) > 8 && (
                          <span className="ax-going-avatar-more mono">+{(ev.attendeeCount || 0) - 8}</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="ax-agenda-actions">
                <button className={`ax-btn ax-btn-sm ax-burst-host ${ev.going ? 'ax-btn-crimson' : 'ax-btn-dark'}`} onClick={() => handleToggle(ev.id)}>
                  {goingBurst?.id === ev.id && (
                    <span key={goingBurst.ts} className="ax-mini-burst" aria-hidden="true">🎉</span>
                  )}
                  {ev.going ? t('agenda.imGoing') : t('agenda.joinGoing')}
                </button>
                {ev.linkedEventId && (
                  <button className="ax-btn ax-btn-outline ax-btn-sm" onClick={() => onOpenGallery(ev.linkedEventId)}>
                    <Camera size={13} /> {t('agenda.photoAlbum')}
                  </button>
                )}
                {ev.sourceUrl && (
                  <a href={ev.sourceUrl} target="_blank" rel="noreferrer" className="ax-agenda-source-link">
                    <span className="ax-desktop-only-inline">{t('common.source')}</span> <ExternalLink size={13} />
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ============================================================================
   FRIENDS PAGE (/friends) — Current Friends & Live Requests
   ============================================================================ */
function FriendsView({
  currentUser,
  friendshipByUid,
  onlineUidSet,
  onOpenUser,
  onComposeAms,
  onExploreMembers,
  onRequireLogin,
  onToast
}) {
  const { t } = useI18n();
  const [data, setData] = useState({ friends: [], incoming: [], outgoing: [] });
  const [loading, setLoading] = useState(true);
  const [busyUid, setBusyUid] = useState('');

  const relSignature = JSON.stringify(friendshipByUid || {});

  const load = useCallback(async () => {
    if (!currentUser?.uid) return;
    setLoading(true);
    try {
      const res = await fetchMyFriendsPage(currentUser.uid);
      setData(res);
    } catch (err) {
      onToast(err.message);
    } finally {
      setLoading(false);
    }
  }, [currentUser?.uid, onToast]);

  useEffect(() => {
    load();
  }, [load, relSignature]);

  if (!currentUser) {
    return (
      <div className="ax-card">
        <div className="ax-card-body" style={{ padding: 28, textAlign: 'center' }}>
          <button className="ax-btn ax-btn-crimson" onClick={onRequireLogin}>
            {t('common.login')}
          </button>
        </div>
      </div>
    );
  }

  async function handleAction(targetUser, mode) {
    if (busyUid) return;
    setBusyUid(targetUser.uid);
    try {
      await updateFriendship(targetUser, mode === 'accept' ? 'add' : 'remove', currentUser);
      if (mode === 'accept') {
        onToast(`✓ ${targetUser.displayName || targetUser.username} — ${t('notif.friendAcceptedToast')}`);
      } else if (mode === 'decline') {
        onToast(`${targetUser.displayName || targetUser.username}: ${t('notif.friendDeclinedToast')}`);
      } else {
        onToast(`${targetUser.displayName || targetUser.username}: ${t('friends.removedToast')}`);
      }
      await load();
    } catch (err) {
      onToast(err.message);
    } finally {
      setBusyUid('');
    }
  }

  const sortedFriends = [...data.friends].sort((a, b) => {
    const aOn = onlineUidSet.has(a.uid) ? 0 : 1;
    const bOn = onlineUidSet.has(b.uid) ? 0 : 1;
    if (aOn !== bOn) return aOn - bOn;
    return (a.username || '').localeCompare(b.username || '');
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {data.incoming.length > 0 && (
        <div className="ax-card">
          <div className="ax-card-head">
            <div>
              <span className="ax-section-eyebrow">Pending</span>
              <h2 className="ax-card-title">
                {t('friends.incomingRequests')}
                <span className="ax-count-badge" style={{ background: 'var(--crimson)', color: '#fff', borderColor: 'var(--crimson)' }}>
                  {data.incoming.length}
                </span>
              </h2>
            </div>
          </div>
          <div className="ax-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {data.incoming.map((u) => (
              <div
                key={u.uid}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '8px 10px',
                  borderRadius: 8,
                  background: 'var(--bg-paper)',
                  border: '1px solid var(--border)',
                  flexWrap: 'wrap'
                }}
              >
                <div
                  style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', minWidth: 0 }}
                  onClick={() => onOpenUser(u.uid)}
                >
                  <UserAvatar
                    uid={u.uid}
                    fallback={u.avatarUrl}
                    alt={u.username}
                    style={{ width: 40, height: 40, borderRadius: '50%', objectFit: 'cover' }}
                  />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                      <UserName uid={u.uid} fallback={u.displayName || u.username} />
                    </div>
                    <div className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                      {u.age || 22}{u.gender === 'f' ? '♀' : u.gender === 'm' ? '♂' : ''} · {u.homeTown || 'Lëtzebuerg'}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="ax-btn ax-btn-crimson ax-btn-sm"
                    disabled={busyUid === u.uid}
                    onClick={() => handleAction(u, 'accept')}
                  >
                    <Check size={13} /> {t('notif.confirmFriend')}
                  </button>
                  <button
                    type="button"
                    className="ax-btn ax-btn-outline ax-btn-sm"
                    disabled={busyUid === u.uid}
                    onClick={() => handleAction(u, 'decline')}
                  >
                    <X size={13} /> {t('notif.declineFriend')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="ax-card">
        <div className="ax-card-head">
          <div>
            <span className="ax-section-eyebrow">{t('friends.eyebrow')}</span>
            <h2 className="ax-card-title">
              {t('friends.title')}
              <span className={`ax-count-badge ${sortedFriends.length === 0 ? 'is-zero' : ''}`}>
                {sortedFriends.length}
              </span>
            </h2>
          </div>
        </div>
        <div className="ax-card-body">
          {loading && sortedFriends.length === 0 ? (
            <div style={{ padding: 20, textAlign: 'center', color: 'var(--ink-muted)' }}>{t('common.loading')}</div>
          ) : sortedFriends.length === 0 ? (
            <div style={{ padding: 28, textAlign: 'center', color: 'var(--ink-muted)' }}>
              <div style={{ marginBottom: 12 }}>{t('friends.empty')}</div>
              <button className="ax-btn ax-btn-crimson ax-btn-sm" onClick={onExploreMembers}>
                <Users size={13} /> {t('friends.browseSingles')}
              </button>
            </div>
          ) : (
            <div className="ax-user-grid">
              {sortedFriends.map((u) => (
                <div key={u.uid} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <UserCard user={u} onlineUidSet={onlineUidSet} onOpenUser={onOpenUser} showGoing={false} />
                  <div style={{ display: 'flex', gap: 5 }}>
                    <button
                      type="button"
                      className="ax-btn ax-btn-outline ax-btn-sm"
                      style={{ flex: 1, justifyContent: 'center', fontSize: 11, padding: '4px 6px' }}
                      onClick={() => onComposeAms(u)}
                    >
                      <Mail size={11} /> AMS
                    </button>
                    <button
                      type="button"
                      className="ax-btn ax-btn-outline ax-btn-sm"
                      style={{ padding: '4px 7px', color: 'var(--ink-muted)' }}
                      disabled={busyUid === u.uid}
                      onClick={() => handleAction(u, 'remove')}
                      title={t('profile.friendsRemove')}
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {data.outgoing.length > 0 && (
        <div className="ax-card">
          <div className="ax-card-head">
            <h3 className="ax-card-title">
              {t('friends.outgoingRequests')}
              <span className="ax-count-badge">{data.outgoing.length}</span>
            </h3>
          </div>
          <div className="ax-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {data.outgoing.map((u) => (
              <div
                key={u.uid}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '7px 10px',
                  borderRadius: 8,
                  background: 'var(--bg-paper)',
                  border: '1px solid var(--border)'
                }}
              >
                <div
                  style={{ display: 'flex', alignItems: 'center', gap: 9, cursor: 'pointer' }}
                  onClick={() => onOpenUser(u.uid)}
                >
                  <UserAvatar
                    uid={u.uid}
                    fallback={u.avatarUrl}
                    alt={u.username}
                    style={{ width: 34, height: 34, borderRadius: '50%', objectFit: 'cover' }}
                  />
                  <strong style={{ fontSize: 13 }}>
                    <UserName uid={u.uid} fallback={u.displayName || u.username} />
                  </strong>
                </div>
                <button
                  type="button"
                  className="ax-btn ax-btn-outline ax-btn-sm"
                  disabled={busyUid === u.uid}
                  onClick={() => handleAction(u, 'remove')}
                >
                  {t('friends.cancelReq')}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
   SINGLES VIEW
   ============================================================================ */
function SinglesView({
  sub,
  ageFrom,
  ageTo,
  currentUser,
  onlineUidSet,
  onChangeAge,
  onChangeSub,
  onOpenUser,
  onComposeAms,
  onRequireLogin,
  onToast
}) {
  const { t } = useI18n();
  const [users, setUsers] = useState([]);
  const [mobileMode, setMobileMode] = useState('deck'); // 'deck' | 'grid'

  useEffect(() => {
    saveSinglesTab(sub);
  }, [sub]);

  useEffect(() => {
    fetchSingles({ sub, days: 7, ageFrom, ageTo, onlineUidSet }).then(setUsers).catch(() => {});
  }, [sub, ageFrom, ageTo, onlineUidSet]);

  return (
    <div className={`ax-card ax-singles-card ${mobileMode === 'deck' ? 'is-mobile-deck' : ''}`}>
      <div className="ax-card-head ax-singles-head">
        <div className="ax-singles-title-row">
          <div>
            <span className="ax-section-eyebrow">{t('singles.eyebrow')}</span>
            <h2 className="ax-card-title">
              {t('nav.singles')}
              <span className={`ax-count-badge ${users.length === 0 ? 'is-zero' : ''}`}>{users.length}</span>
            </h2>
          </div>

          <div className="ax-singles-head-right">
            <div className="ax-age-filter">
              <span className="ax-desktop-only-inline" style={{ color: 'var(--ink-muted)' }}>{t('common.age')}:</span>
              <select className="ax-select ax-filter-select-mini" aria-label="Min age" value={ageFrom} onChange={(e) => onChangeAge(Number(e.target.value), ageTo)}>
                {[18, 20, 22, 25, 30, 35].map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
              <span>–</span>
              <select className="ax-select ax-filter-select-mini" aria-label="Max age" value={ageTo} onChange={(e) => onChangeAge(ageFrom, Number(e.target.value))}>
                {[25, 30, 35, 45, 55, 75].map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>

            <button
              type="button"
              className="ax-singles-mode-btn"
              onClick={() => setMobileMode((m) => (m === 'deck' ? 'grid' : 'deck'))}
              title={mobileMode === 'deck' ? 'Grid view' : 'Swipe view'}
              aria-label={mobileMode === 'deck' ? 'Grid view' : 'Swipe view'}
            >
              {mobileMode === 'deck' ? <LayoutGrid size={16} /> : <Layers size={16} />}
            </button>
          </div>
        </div>

        <div className="ax-pill-group ax-singles-tabs">
          <button className={`ax-pill-tab ${sub === 'all' ? 'active' : ''}`} onClick={() => onChangeSub('all')}>
            <span className="ax-desktop-only-inline">{t('singles.allSingles')}</span>
            <span className="ax-mobile-only-inline">{t('singles.tabAll')}</span>
          </button>
          <button className={`ax-pill-tab ${sub === 'f' ? 'active' : ''}`} onClick={() => onChangeSub('f')}>
            <span className="ax-desktop-only-inline">{t('nav.women')}</span>
            <span className="ax-mobile-only-inline">{t('singles.tabWomen')}</span>
          </button>
          <button className={`ax-pill-tab ${sub === 'm' ? 'active' : ''}`} onClick={() => onChangeSub('m')}>
            <span className="ax-desktop-only-inline">{t('nav.men')}</span>
            <span className="ax-mobile-only-inline">{t('singles.tabMen')}</span>
          </button>
          <button className={`ax-pill-tab ${sub === 'online' ? 'active' : ''}`} onClick={() => onChangeSub('online')}>
            ● {t('singles.tabOnline')}
          </button>
          <button className={`ax-pill-tab ${sub === 'going' ? 'active' : ''}`} onClick={() => onChangeSub('going')}>
            <span className="ax-desktop-only-inline">{t('nav.singlesGoing')}</span>
            <span className="ax-mobile-only-inline">{t('singles.tabGoing')}</span>
          </button>
        </div>
      </div>

      <div className="ax-card-body ax-singles-body">
        {/* Mobile immersive swipe-to-flip card deck */}
        {mobileMode === 'deck' && (
          <div className="ax-singles-mobile-deck-wrap">
            <SinglesSwipeDeck
              users={users}
              filterKey={`${sub}:${ageFrom}:${ageTo}`}
              currentUser={currentUser}
              onlineUidSet={onlineUidSet}
              onOpenUser={onOpenUser}
              onComposeAms={onComposeAms}
              onRequireLogin={onRequireLogin}
              onToast={onToast}
            />
          </div>
        )}

        {/* Classic responsive grid (always shown on desktop; optional toggle on mobile) */}
        <div className={mobileMode === 'deck' ? 'ax-singles-desktop-grid-wrap' : ''}>
          {users.length === 0 ? (
            <div style={{ padding: 20, textAlign: 'center', color: 'var(--ink-muted)' }}>{t('singles.noneFound')}</div>
          ) : (
            <div className="ax-user-grid">
              {users.map((u) => (
                <UserCard key={u.uid} user={u} onlineUidSet={onlineUidSet} onOpenUser={onOpenUser} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   SETTINGS VIEW
   ============================================================================ */
function SettingsView({ currentUser, onSaved, onDeleted, onLogout, onPushChanged, onToast }) {
  const { t } = useI18n();
  const [form, setForm] = useState(currentUser || {});
  const [cropSrc, setCropSrc] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [pushState, setPushState] = useState({
    supported: false,
    iosNeedsInstall: false,
    permission: 'default',
    subscribed: false
  });
  const [pushBusy, setPushBusy] = useState(false);
  const [testingPush, setTestingPush] = useState(false);

  const loadPushState = useCallback(() => {
    getWebPushState().then(setPushState).catch(() => {});
  }, []);

  useEffect(() => {
    if (currentUser) setForm(currentUser);
  }, [currentUser]);

  useEffect(() => {
    loadPushState();
  }, [loadPushState]);

  if (!currentUser) return null;

  async function handleTogglePush() {
    setPushBusy(true);
    try {
      if (pushState.subscribed) {
        await disableWebPush();
        onToast(t('push.disabledToast'));
      } else {
        await enableWebPush();
        onToast(t('push.enabledToast'));
      }
      loadPushState();
      onPushChanged?.();
    } catch (err) {
      onToast(err.message);
      loadPushState();
    } finally {
      setPushBusy(false);
    }
  }

  async function handleSendTestPush() {
    setTestingPush(true);
    try {
      await sendTestWebPush();
      onToast(t('push.testSent'));
    } catch (err) {
      onToast(err.message);
    } finally {
      setTestingPush(false);
    }
  }

  function onAvatarFile(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    e.target.value = '';
    const r = new FileReader();
    r.onload = () => setCropSrc(String(r.result || ''));
    r.readAsDataURL(f);
  }

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await updateMyProfile(currentUser, form);
      onSaved(updated);
    } catch (err) {
      onToast(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteAccount() {
    setDeleting(true);
    try {
      await deleteMyAccount();
      onDeleted?.();
    } catch (err) {
      onToast(err.message);
      setDeleting(false);
    }
  }

  return (
    <div style={{ maxWidth: 660, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="ax-card" style={{ marginBottom: 0 }}>
        <div className="ax-card-head">
          <div>
            <span className="ax-section-eyebrow">Account</span>
            <h2 className="ax-card-title">{t('settings.title')} — {currentUser.displayName || currentUser.username}</h2>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <LanguageSwitcher />
            {onLogout && (
              <button type="button" className="ax-btn ax-btn-outline ax-btn-sm" onClick={onLogout}>
                <LogOut size={13} /> {t('common.logout')}
              </button>
            )}
          </div>
        </div>
        <form onSubmit={save} className="ax-card-body" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div><label style={{ fontSize: 12, fontWeight: 600 }}>{t('common.name')}</label><input className="ax-input" value={form.displayName || ''} onChange={(e) => setForm({ ...form, displayName: e.target.value })} /></div>
          <div><label style={{ fontSize: 12, fontWeight: 600 }}>{t('settings.profession')}</label><input className="ax-input" value={form.profession || ''} onChange={(e) => setForm({ ...form, profession: e.target.value })} /></div>
          <div><label style={{ fontSize: 12, fontWeight: 600 }}>{t('common.age')}</label><input type="number" className="ax-input" value={form.age || 22} onChange={(e) => setForm({ ...form, age: Number(e.target.value) })} /></div>
          <div><label style={{ fontSize: 12, fontWeight: 600 }}>{t('settings.hometown')}</label><input className="ax-input" value={form.homeTown || ''} onChange={(e) => setForm({ ...form, homeTown: e.target.value })} /></div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600 }}>{t('common.gender')}</label>
            <select className="ax-select" value={form.gender || '-'} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
              <option value="-">—</option>
              <option value="m">{t('common.male')} (♂)</option>
              <option value="f">{t('common.female')} (♀)</option>
            </select>
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600 }}>{t('common.singleStatus')}</label>
            <select className="ax-select" value={form.isSingle ? 'y' : 'n'} onChange={(e) => setForm({ ...form, isSingle: e.target.value === 'y' })}>
              <option value="y">{t('common.yesSingle')}</option>
              <option value="n">{t('common.no')}</option>
            </select>
          </div>
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={{ fontSize: 12, fontWeight: 600 }}>{t('common.profilePic')}</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 6 }}>
              <img
                src={resolveAvatarUrl(form.avatarUrl, form.gender, currentUser?.uid)}
                alt={t('common.profilePic')}
                style={{ width: 52, height: 52, borderRadius: '50%', objectFit: 'cover', border: '1.5px solid var(--ink)', flexShrink: 0 }}
              />
              <input type="file" accept="image/*" onChange={onAvatarFile} style={{ display: 'block', fontSize: 12 }} />
            </div>
          </div>
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={{ fontSize: 12, fontWeight: 600 }}>{t('settings.bio')}</label>
            <textarea className="ax-textarea" rows={3} value={form.bio || ''} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
          </div>
          <div style={{ gridColumn: '1 / -1', textAlign: 'right' }}>
            <button className="ax-btn ax-btn-crimson" disabled={saving}><Check size={14} /> {saving ? t('common.saving') : t('common.save')}</button>
          </div>
        </form>
      </div>

      {/* Live Push Notifications (iOS 16.4+ Home Screen PWA & Android Chrome) */}
      <div className="ax-card" style={{ marginBottom: 0 }}>
        <div className="ax-card-head">
          <div>
            <span className="ax-section-eyebrow">{t('push.eyebrow')}</span>
            <h3 className="ax-card-title">
              <BellRing size={15} /> {t('push.title')}
            </h3>
          </div>
          {pushState.supported && (
            <span className={`ax-push-status-pill ${pushState.subscribed ? 'on' : 'off'}`}>
              {pushState.subscribed ? `● ${t('push.enabled')}` : `○ ${t('push.disabled')}`}
            </span>
          )}
        </div>
        <div className="ax-card-body">
          <p style={{ margin: '0 0 12px', fontSize: 12.5, color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
            {t('push.desc')}
          </p>

          {pushState.iosNeedsInstall ? (
            <div style={{ padding: '10px 12px', borderRadius: 8, background: 'var(--bg-paper)', border: '1px solid var(--border)', fontSize: 12.5, color: 'var(--ink)' }}>
              {t('push.iosInstallFirst')}
            </div>
          ) : !pushState.supported ? (
            <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{t('push.unsupported')}</div>
          ) : pushState.permission === 'denied' ? (
            <div style={{ fontSize: 12.5, color: 'var(--crimson)', fontWeight: 600 }}>{t('push.blocked')}</div>
          ) : (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                className={`ax-btn ax-btn-sm ${pushState.subscribed ? 'ax-btn-outline' : 'ax-btn-crimson'}`}
                disabled={pushBusy}
                onClick={handleTogglePush}
              >
                {pushState.subscribed ? <BellOff size={13} /> : <BellRing size={13} />}
                {pushState.subscribed ? t('push.disable') : t('push.enable')}
              </button>
              {pushState.subscribed && (
                <button
                  type="button"
                  className="ax-btn ax-btn-dark ax-btn-sm"
                  disabled={testingPush}
                  onClick={handleSendTestPush}
                >
                  <Send size={13} /> {t('push.testBtn')}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Self-Service Automated GDPR Account Deletion */}
      <div className="ax-card" style={{ borderColor: 'rgba(224,30,36,0.35)', marginBottom: 0 }}>
        <div className="ax-card-head" style={{ borderBottomColor: 'rgba(224,30,36,0.18)' }}>
          <div>
            <span className="ax-section-eyebrow">{t('settings.deleteEyebrow')}</span>
            <h3 className="ax-card-title" style={{ color: 'var(--crimson)' }}>
              <Trash2 size={15} /> {t('settings.deleteTitle')}
            </h3>
          </div>
        </div>
        <div className="ax-card-body">
          <p style={{ margin: '0 0 12px', fontSize: 12.5, color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
            {t('settings.deleteDesc')}
          </p>

          {!confirmDelete ? (
            <button
              type="button"
              className="ax-btn ax-btn-outline ax-btn-sm"
              style={{ borderColor: 'var(--crimson)', color: 'var(--crimson)' }}
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 size={13} /> {t('settings.deleteBtn')}
            </button>
          ) : (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                className="ax-btn ax-btn-crimson ax-btn-sm"
                disabled={deleting}
                onClick={handleDeleteAccount}
              >
                <Trash2 size={13} /> {deleting ? t('settings.deleting') : t('settings.deleteConfirm')}
              </button>
              <button
                type="button"
                className="ax-btn ax-btn-outline ax-btn-sm"
                disabled={deleting}
                onClick={() => setConfirmDelete(false)}
              >
                {t('common.cancel')}
              </button>
            </div>
          )}
        </div>
      </div>

      {cropSrc && (
        <ImageCenterModal
          src={cropSrc}
          shape="circle"
          outputWidth={400}
          outputHeight={400}
          onCancel={() => setCropSrc('')}
          onConfirm={(webpUrl) => {
            setForm((cur) => ({ ...cur, avatarDataUrl: webpUrl, avatarUrl: webpUrl }));
            setCropSrc('');
          }}
        />
      )}
    </div>
  );
}

/* ============================================================================
   MODALS: MANDATORY FIRST-TIME ONBOARDING, MAGIC LINK, AMS, CROWD UPLOAD
   ============================================================================ */
function OnboardingModal({ currentUser, onCompleted, onToast }) {
  const { t } = useI18n();
  const [name, setName] = useState(currentUser?.displayName && currentUser.displayName !== currentUser.username ? currentUser.displayName : '');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('');
  const [single, setSingle] = useState('');
  const [avatarPreview, setAvatarPreview] = useState(currentUser?.avatarUrl || '');
  const [avatarDataUrl, setAvatarDataUrl] = useState('');
  const [cropSrc, setCropSrc] = useState('');
  const [saving, setSaving] = useState(false);

  const parsedAge = parseInt(age, 10);
  const canSave =
    name.trim().length >= 2 &&
    !Number.isNaN(parsedAge) &&
    parsedAge >= 18 &&
    parsedAge <= 75 &&
    (gender === 'm' || gender === 'f') &&
    (single === 'y' || single === 'n');

  function onPickAvatar(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    e.target.value = '';
    const r = new FileReader();
    r.onload = () => setCropSrc(String(r.result || ''));
    r.readAsDataURL(f);
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!canSave) return;
    setSaving(true);
    try {
      const updated = await updateMyProfile(currentUser, {
        displayName: name.trim(),
        syncUsername: true,
        age: parsedAge,
        gender,
        isSingle: single === 'y',
        avatarDataUrl
      });
      onCompleted(updated);
    } catch (err) {
      onToast(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="ax-modal-backdrop ax-onboarding-backdrop">
      <div className="ax-modal" style={{ maxWidth: 450 }}>
        <div className="ax-modal-head">
          <div>
            <div className="mono" style={{ fontSize: 10, color: '#f59e0b', letterSpacing: '0.1em', textTransform: 'uppercase' }}>
              {t('onboard.eyebrow')}
            </div>
            <strong style={{ fontSize: 16 }}>{t('onboard.title')}</strong>
          </div>
        </div>

        <form onSubmit={handleSave} style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 13 }}>
          <p style={{ margin: 0, fontSize: 12.5, color: 'var(--ink-secondary)' }}>
            {t('onboard.intro')}
          </p>

          {/* Optional Picture Upload */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 10, background: 'var(--bg-paper)', borderRadius: 10, border: '1px solid var(--border)' }}>
            <img
              src={avatarDataUrl || resolveAvatarUrl(avatarPreview, gender, currentUser?.uid)}
              alt={t('common.profilePic')}
              style={{ width: 62, height: 62, borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--ink)', flexShrink: 0 }}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                {t('common.profilePic')} <span style={{ fontWeight: 400, color: 'var(--ink-muted)' }}>({t('common.optional')})</span>
              </label>
              <input type="file" accept="image/*" onChange={onPickAvatar} style={{ fontSize: 11.5, maxWidth: '100%' }} />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr', gap: 10 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>{t('common.name')} *</label>
              <input
                className="ax-input"
                placeholder={t('splash.namePlaceholder')}
                required
                minLength={2}
                maxLength={32}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>{t('common.age')} *</label>
              <input
                type="number"
                className="ax-input"
                placeholder={t('splash.agePlaceholder')}
                required
                min={18}
                max={75}
                value={age}
                onChange={(e) => setAge(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 5 }}>{t('common.gender')} *</label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <button
                type="button"
                className={`ax-btn ${gender === 'm' ? 'ax-btn-dark' : 'ax-btn-outline'}`}
                onClick={() => setGender('m')}
              >
                ♂ {t('common.male')}
              </button>
              <button
                type="button"
                className={`ax-btn ${gender === 'f' ? 'ax-btn-dark' : 'ax-btn-outline'}`}
                onClick={() => setGender('f')}
              >
                ♀ {t('common.female')}
              </button>
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 5 }}>{t('common.singleStatus')} *</label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <button
                type="button"
                className={`ax-btn ${single === 'y' ? 'ax-btn-crimson' : 'ax-btn-outline'}`}
                onClick={() => setSingle('y')}
              >
                {t('common.yesSingle')}
              </button>
              <button
                type="button"
                className={`ax-btn ${single === 'n' ? 'ax-btn-dark' : 'ax-btn-outline'}`}
                onClick={() => setSingle('n')}
              >
                {t('common.notSingle')}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="ax-btn ax-btn-crimson"
            style={{ width: '100%', marginTop: 4, opacity: canSave && !saving ? 1 : 0.45, cursor: canSave && !saving ? 'pointer' : 'not-allowed' }}
            disabled={!canSave || saving}
          >
            <Check size={14} /> {saving ? t('common.saving') : t('onboard.saveContinue')}
          </button>
        </form>
      </div>
      {cropSrc && (
        <ImageCenterModal
          src={cropSrc}
          shape="circle"
          outputWidth={400}
          outputHeight={400}
          onCancel={() => setCropSrc('')}
          onConfirm={(webpUrl) => {
            setAvatarPreview(webpUrl);
            setAvatarDataUrl(webpUrl);
            setCropSrc('');
          }}
        />
      )}
    </div>
  );
}

function MagicEmailConfirmModal({ onSubmit, onCancel, onToast }) {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    try {
      await onSubmit(email.trim());
    } catch (err) {
      onToast(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="ax-modal-backdrop ax-onboarding-backdrop">
      <div className="ax-modal" style={{ maxWidth: 420 }}>
        <div className="ax-modal-head">
          <strong>{t('auth.confirmTitle')}</strong>
          <button className="ax-btn ax-btn-ghost-dark ax-btn-sm" onClick={onCancel}><X size={14} /></button>
        </div>
        <form onSubmit={submit} style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 11 }}>
          <p style={{ margin: 0, fontSize: 12.5, color: 'var(--ink-secondary)' }}>
            {t('auth.confirmIntro')}
          </p>
          <input
            type="email"
            className="ax-input"
            placeholder="Email"
            required
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <button className="ax-btn ax-btn-crimson" disabled={loading}>
            {loading ? t('auth.loggingIn') : t('auth.confirmBtn')}
          </button>
        </form>
      </div>
    </div>
  );
}

function AuthModal({ onClose, onSignedIn, onToast }) {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [sentEmail, setSentEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [verifying, setVerifying] = useState(false);

  async function requestLink(e) {
    e.preventDefault();
    if (!email.trim()) return;
    setSending(true);
    try {
      const res = await sendMagicLink(email.trim());
      setSentEmail(res.email);
      setOtpCode('');
      trackEvent('magic-link-requested', { source: 'modal' });
      onToast(`${t('rail.magicSent')} ${res.email}!`);
    } catch (err) {
      onToast(err.message);
    } finally {
      setSending(false);
    }
  }

  async function submitOtp(e, overrideCode) {
    if (e) e.preventDefault();
    const clean = String(overrideCode ?? otpCode).replace(/\D/g, '').slice(0, 6);
    if (!sentEmail || clean.length !== 6 || verifying) return;
    setVerifying(true);
    try {
      const profile = await verifyEmailOtp(sentEmail, clean);
      trackEvent('otp-login-success', { source: 'modal' });
      if (onSignedIn) {
        onSignedIn(profile);
      } else {
        onClose();
      }
    } catch (err) {
      onToast(err.message);
    } finally {
      setVerifying(false);
    }
  }

  return (
    <div className="ax-modal-backdrop ax-compose-backdrop" onClick={onClose}>
      <div className="ax-modal" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
        <div className="ax-modal-head">
          <strong>{t('auth.title')}</strong>
          <button className="ax-btn ax-btn-ghost-dark ax-btn-sm" onClick={onClose}><X size={14} /></button>
        </div>
        <div style={{ padding: 18 }}>
          {sentEmail ? (
            <form onSubmit={submitOtp} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <p style={{ margin: 0, fontSize: 13, lineHeight: 1.45 }}>
                {t('auth.sent1')} <strong>{sentEmail}</strong>.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink)' }}>
                  {t('auth.otpLabel')}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  autoFocus
                  className="ax-input ax-otp-input"
                  placeholder={t('auth.otpPlaceholder')}
                  value={otpCode}
                  disabled={verifying}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                    setOtpCode(digits);
                    if (digits.length === 6) {
                      submitOtp(null, digits);
                    }
                  }}
                />
                <p style={{ margin: 0, fontSize: 11.5, color: 'var(--ink-muted)', lineHeight: 1.4 }}>
                  {t('auth.otpHint')}
                </p>
              </div>
              <button
                type="submit"
                className="ax-btn ax-btn-crimson"
                disabled={verifying || otpCode.length !== 6}
              >
                {verifying ? t('auth.otpVerifying') : t('auth.otpVerify')}
              </button>
              <button
                type="button"
                className="ax-btn ax-btn-outline ax-btn-sm"
                disabled={verifying}
                onClick={() => {
                  setSentEmail('');
                  setOtpCode('');
                }}
              >
                {t('auth.otherEmail')}
              </button>
            </form>
          ) : (
            <form onSubmit={requestLink} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                {t('auth.intro')}
              </p>
              <input
                type="email"
                className="ax-input"
                placeholder="Email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <button className="ax-btn ax-btn-crimson" disabled={sending}>
                {sending ? t('rail.sendingLink') : t('common.login')}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

function AmsComposeModal({ target, currentUser, onClose, onSent, onToast }) {
  const { t } = useI18n();
  const [users, setUsers] = useState([]);
  const [recipientUid, setRecipientUid] = useState(target?.uid || '');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    fetchAllUsersBrief().then(setUsers).catch(() => {});
  }, []);

  async function send(e) {
    e.preventDefault();
    const rec = users.find((u) => u.uid === recipientUid) || target;
    setSending(true);
    try {
      await sendAmsMessage({ recipient: rec, message, currentUser });
      onSent();
    } catch (err) {
      onToast(err.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="ax-modal-backdrop ax-compose-backdrop" onClick={onClose}>
      <div className="ax-modal" onClick={(e) => e.stopPropagation()}>
        <div className="ax-modal-head">
          <strong>{t('ams.composeTitle')}</strong>
          <button className="ax-btn ax-btn-ghost-dark ax-btn-sm" onClick={onClose}><X size={14} /></button>
        </div>
        <form onSubmit={send} style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <select className="ax-select" required value={recipientUid} onChange={(e) => setRecipientUid(e.target.value)}>
            <option value="">{t('ams.chooseRecipient')}</option>
            {users.filter((u) => u.uid !== currentUser?.uid).map((u) => (
              <option key={u.uid} value={u.uid}>{u.displayName || u.username} ({u.homeTown || 'LU'})</option>
            ))}
          </select>
          <textarea
            className="ax-textarea"
            rows={4}
            required
            autoFocus={Boolean(target?.uid)}
            placeholder={t('ams.msgPlaceholder')}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
          <div style={{ textAlign: 'right' }}>
            <button className="ax-btn ax-btn-crimson" disabled={sending}>
              <Send size={13} /> {sending ? t('common.sending') : t('common.send')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* Crowd Multi-Photo Upload -> Canvas EXIF/GPS Strip + WebP Full & 400px Thumb -> Cloud Storage */
function renderResizedWebp(file, maxDim, addStamp) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Ongültegt Bild.'));
    };
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        if (addStamp) {
          ctx.fillStyle = 'rgba(17,17,20,0.78)';
          ctx.fillRect(width - 108, height - 28, 96, 20);
          ctx.fillStyle = '#e01e24';
          ctx.fillRect(width - 108, height - 28, 4, 20);
          ctx.font = 'bold 12px Inter, Arial, sans-serif';
          ctx.fillStyle = '#ffffff';
          ctx.fillText('alex.lu', width - 96, height - 14);
        }
        // Encode as WebP where supported; iOS Safari silently falls back to uncompressed PNG
        // (which can exceed the 2 MB Storage rule!), so fall back to compact JPEG when WebP isn't encoded.
        const initialQ = maxDim > 600 ? 0.84 : 0.78;
        let out = canvas.toDataURL('image/webp', initialQ);
        const mime = out.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg';
        if (mime === 'image/jpeg') {
          out = canvas.toDataURL('image/jpeg', initialQ);
        }
        // Guarantee payload stays safely under the 2 MB Storage upload limit (2.1M base64 chars ~= 1.55 MB binary)
        const maxChars = maxDim > 600 ? 2_100_000 : 450_000;
        if (out.length > maxChars) {
          out = canvas.toDataURL(mime, 0.7);
        }
        if (out.length > maxChars) {
          out = canvas.toDataURL(mime, 0.56);
        }
        resolve(out);
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.src = objectUrl;
  });
}

function getDefaultNightDate() {
  const now = new Date();
  // Between 00:00 and 06:00, night owls are uploading from the night that just started yesterday
  if (now.getHours() < 6) {
    now.setDate(now.getDate() - 1);
  }
  return now.toISOString().slice(0, 10);
}

function normalizeVenueMatch(str = '') {
  return String(str)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function buildVenueFromEvent(ev, locs = []) {
  if (!ev) return null;
  return (
    locs.find((l) => l.id === ev.locationId) ||
    locs.find((l) => normalizeVenueMatch(l.name) === normalizeVenueMatch(ev.locationName)) || {
      id: ev.locationId || '',
      name: ev.locationName || 'Venue',
      address: 'Lëtzebuerg',
      categoryId: ev.categoryId || 1
    }
  );
}

function UploadPhotoModal({ defaultEventId, defaultEvent = null, currentUser, onClose, onUploaded, onToast }) {
  const { t } = useI18n();
  const [events, setEvents] = useState(() => (defaultEvent ? [defaultEvent] : []));
  const [locations, setLocations] = useState([]);
  const [loadingData, setLoadingData] = useState(true);

  // Direct event lock when opened via "Fotoen derbäisetzen" inside an existing Event gallery
  const [lockedEvent, setLockedEvent] = useState(() => (defaultEvent && defaultEvent.id ? defaultEvent : null));

  // Step 1: Venue picker state
  const [venueQuery, setVenueQuery] = useState('');
  const [venueCatFilter, setVenueCatFilter] = useState(0);
  const [selectedVenue, setSelectedVenue] = useState(() =>
    defaultEvent ? buildVenueFromEvent(defaultEvent) : null
  );
  const [customCategoryId, setCustomCategoryId] = useState(2);

  // Step 2: Matched Event vs. Regular Night (Date)
  const [targetMode, setTargetMode] = useState(() => (defaultEvent || defaultEventId ? 'event' : 'date'));
  const [selectedEventId, setSelectedEventId] = useState(defaultEvent?.id || defaultEventId || '');
  const [nightDate, setNightDate] = useState(getDefaultNightDate);
  const [nightTitle, setNightTitle] = useState('');

  // Step 3: Photos & upload state
  const [caption, setCaption] = useState('');
  const [time, setTime] = useState('01:30');
  const [stamp, setStamp] = useState(true);
  const [files, setFiles] = useState([]); // [{ file, name, thumbDataUrl, customThumb? }]
  const [preparing, setPreparing] = useState(null); // { done, total } | null
  const [cropIdx, setCropIdx] = useState(-1);
  const [cropSrc, setCropSrc] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null); // { done, total } | null

  useEffect(() => {
    let active = true;
    const targetId = defaultEvent?.id || defaultEventId || '';
    Promise.all([
      fetchEvents(0, { maxResults: 300 }),
      fetchLocations(),
      targetId && !defaultEvent ? fetchEventById(targetId).catch(() => null) : Promise.resolve(defaultEvent)
    ])
      .then(([evs, locs, directEv]) => {
        if (!active) return;
        const matchedEv = directEv || (targetId ? evs.find((e) => e.id === targetId) : null);
        const mergedEvents = matchedEv && !evs.some((e) => e.id === matchedEv.id) ? [matchedEv, ...evs] : evs;
        setEvents(mergedEvents);
        setLocations(locs);

        if (matchedEv) {
          setLockedEvent(matchedEv);
          setSelectedVenue(buildVenueFromEvent(matchedEv, locs));
          setSelectedEventId(matchedEv.id);
          setTargetMode('event');
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingData(false);
      });
    return () => {
      active = false;
    };
  }, [defaultEventId, defaultEvent]);

  const getEventsForVenue = useCallback(
    (venue) => {
      if (!venue) return [];
      const vNorm = normalizeVenueMatch(venue.name);
      const todayMs = Date.now();
      return events
        .filter((ev) => {
          if (venue.id && ev.locationId === venue.id) return true;
          const eNorm = normalizeVenueMatch(ev.locationName);
          return vNorm && eNorm && (eNorm === vNorm || eNorm.includes(vNorm) || vNorm.includes(eNorm));
        })
        .sort((a, b) => {
          const da = Math.abs(new Date(a.dateKey || tsToIso(a.eventDate) || 0).getTime() - todayMs);
          const db = Math.abs(new Date(b.dateKey || tsToIso(b.eventDate) || 0).getTime() - todayMs);
          return da - db;
        });
    },
    [events]
  );

  const venueEvents = selectedVenue ? getEventsForVenue(selectedVenue) : [];

  function handleSelectVenue(venue) {
    setLockedEvent(null);
    setSelectedVenue(venue);
    const matched = getEventsForVenue(venue);
    if (matched.length > 0) {
      setTargetMode('event');
      setSelectedEventId(matched[0].id);
    } else {
      setTargetMode('date');
      setSelectedEventId('');
    }
  }

  function handleSelectCustomVenue(name) {
    const clean = name.trim();
    if (!clean) return;
    setLockedEvent(null);
    const customVenue = {
      id: '',
      name: clean,
      address: 'Nei Venue · Lëtzebuerg',
      categoryId: customCategoryId,
      isCustom: true
    };
    setSelectedVenue(customVenue);
    const matched = getEventsForVenue(customVenue);
    if (matched.length > 0) {
      setTargetMode('event');
      setSelectedEventId(matched[0].id);
    } else {
      setTargetMode('date');
      setSelectedEventId('');
    }
  }

  const normalizedQuery = normalizeVenueMatch(venueQuery);
  const filteredVenues = locations
    .filter((l) => {
      if (venueCatFilter > 0 && Number(l.categoryId) !== venueCatFilter) return false;
      if (!normalizedQuery) return true;
      const hay = normalizeVenueMatch(`${l.name} ${l.address || ''}`);
      return hay.includes(normalizedQuery);
    })
    .sort((a, b) => {
      const aEvs = getEventsForVenue(a).length;
      const bEvs = getEventsForVenue(b).length;
      if (!normalizedQuery && aEvs !== bEvs) return bEvs - aEvs;
      return (a.name || '').localeCompare(b.name || '');
    });

  const exactVenueMatch = locations.some((l) => normalizeVenueMatch(l.name) === normalizedQuery);

  async function onPickFiles(e) {
    const rawPicked = Array.from(e.target.files || []);
    e.target.value = '';
    if (rawPicked.length === 0) return;

    const remaining = Math.max(0, MAX_UPLOAD_PHOTOS - files.length);
    if (remaining === 0) {
      onToast(`Max. ${MAX_UPLOAD_PHOTOS} Fotoen pro Session.`);
      return;
    }
    const picked = rawPicked.slice(0, remaining);
    if (rawPicked.length > remaining) {
      onToast(`Max. ${MAX_UPLOAD_PHOTOS} Fotoen pro Session (${picked.length} gewielt).`);
    }

    setPreparing({ done: 0, total: picked.length });
    const previews = [];
    for (let i = 0; i < picked.length; i++) {
      const f = picked[i];
      try {
        const thumbDataUrl = await renderResizedWebp(f, 400, false);
        previews.push({ file: f, name: f.name, thumbDataUrl });
      } catch {
        // skip unreadable file
      }
      setPreparing({ done: i + 1, total: picked.length });
    }
    setPreparing(null);
    setFiles((prev) => [...prev, ...previews].slice(0, MAX_UPLOAD_PHOTOS));
  }

  async function openCropForIdx(idx) {
    const item = files[idx];
    if (!item) return;
    try {
      const fullPreview = await renderResizedWebp(item.file, 1400, stamp);
      setCropIdx(idx);
      setCropSrc(fullPreview);
    } catch {
      onToast('Bild konnt net geluede ginn.');
    }
  }

  async function submit(e) {
    e.preventDefault();
    if (!lockedEvent && !selectedVenue) return onToast(t('toast.pickVenue'));
    if (files.length === 0) return onToast(t('toast.pickPhoto'));
    setUploading(true);
    setUploadProgress({ done: 0, total: files.length });
    try {
      let targetEventId = lockedEvent?.id || selectedEventId;
      if (!lockedEvent && (targetMode === 'date' || !targetEventId)) {
        targetEventId = await findOrCreateVenueNightEvent({
          locationId: selectedVenue.isCustom ? '' : selectedVenue.id,
          customLocation: selectedVenue.isCustom ? selectedVenue.name : '',
          categoryId: selectedVenue.isCustom ? customCategoryId : selectedVenue.categoryId,
          date: nightDate,
          nightTitle,
          currentUser
        });
      }
      const res = await uploadPartyPhotos({
        eventId: targetEventId,
        photos: files.map((f) => ({
          caption,
          time,
          getImageData: async () => ({
            dataUrl: await renderResizedWebp(f.file, 1400, stamp),
            thumbDataUrl: f.thumbDataUrl
          })
        })),
        currentUser,
        onProgress: (done, total) => setUploadProgress({ done, total })
      });
      trackEvent('photo-upload', { count: res.count, mode: lockedEvent ? 'event-direct' : targetMode });
      onUploaded(targetEventId, res.count);
    } catch (err) {
      onToast(err.message);
    } finally {
      setUploading(false);
      setUploadProgress(null);
    }
  }

  const formattedNightDate = /^\d{4}-\d{2}-\d{2}$/.test(nightDate)
    ? `${nightDate.slice(8, 10)}.${nightDate.slice(5, 7)}.${nightDate.slice(0, 4)}`
    : nightDate;

  return createPortal(
    <div className="ax-modal-backdrop ax-compose-backdrop ax-upload-backdrop" onClick={uploading ? undefined : onClose}>
      <div className="ax-modal ax-upload-modal" onClick={(e) => e.stopPropagation()}>
        <div className="ax-modal-head">
          <div>
            <div className="mono" style={{ fontSize: 10, color: '#f59e0b', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
              {lockedEvent ? `${lockedEvent.locationName || 'EVENT'} · ${formatCoolDate(lockedEvent.dateKey || tsToIso(lockedEvent.eventDate))}` : t('upload.eyebrow')}
            </div>
            <strong>{lockedEvent ? lockedEvent.title || lockedEvent.name : t('upload.title')}</strong>
          </div>
          <button type="button" className="ax-btn ax-btn-ghost-dark ax-btn-sm" disabled={uploading} onClick={onClose}><X size={14} /></button>
        </div>

        <form onSubmit={submit} className="ax-upload-body">
          {/* DIRECT LOCKED EVENT MODE (opened from "Fotoen derbäisetzen" inside an event) */}
          {lockedEvent ? (
            <div className="ax-upload-step">
              <div className="ax-selected-venue-pill" style={{ gap: 10 }}>
                <img
                  src={lockedEvent.thumbUrl || '/assets/events/club-melusina.jpg'}
                  alt={lockedEvent.name || lockedEvent.title}
                  style={{ width: 44, height: 44, borderRadius: 7, objectFit: 'cover', flexShrink: 0, border: '1px solid var(--border)' }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 13.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {lockedEvent.title || lockedEvent.name}
                  </div>
                  <div className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                    {formatCoolDate(lockedEvent.dateKey || tsToIso(lockedEvent.eventDate))} · {lockedEvent.pictureCount || 0} {t('common.photos')}
                  </div>
                </div>
                <button
                  type="button"
                  className="ax-btn ax-btn-outline ax-btn-sm"
                  style={{ padding: '4px 9px', fontSize: 11, flexShrink: 0 }}
                  disabled={uploading}
                  onClick={() => {
                    setLockedEvent(null);
                    setSelectedVenue(null);
                    setSelectedEventId('');
                  }}
                >
                  {t('upload.changeVenue')}
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* STEP 1: VENUE PICKER */}
              <div className="ax-upload-step">
                <div className="ax-upload-step-head">
                  <span className="ax-step-num">1</span>
                  <span>{t('upload.step1')}</span>
                  {selectedVenue && (
                    <button
                      type="button"
                      className="ax-btn ax-btn-outline ax-btn-sm"
                      style={{ marginLeft: 'auto', padding: '3px 9px', fontSize: 11 }}
                      onClick={() => {
                        setSelectedVenue(null);
                        setSelectedEventId('');
                      }}
                    >
                      {t('upload.changeVenue')}
                    </button>
                  )}
                </div>

                {selectedVenue ? (
                  <div className="ax-selected-venue-pill">
                    <MapPin size={16} color="var(--crimson)" style={{ flexShrink: 0 }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>{selectedVenue.name}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                        {selectedVenue.address} · {t(`cat.${selectedVenue.isCustom ? customCategoryId : selectedVenue.categoryId}`) || CATEGORIES[selectedVenue.isCustom ? customCategoryId : selectedVenue.categoryId] || 'Venue'}
                      </div>
                    </div>
                    {selectedVenue.isCustom && (
                      <select
                        className="ax-select"
                        style={{ width: 'auto', padding: '4px 8px', fontSize: 11.5 }}
                        value={customCategoryId}
                        onChange={(e) => setCustomCategoryId(Number(e.target.value))}
                      >
                        {Object.entries(CATEGORIES).map(([id, label]) => (
                          <option key={id} value={id}>{t(`cat.${id}`) || label}</option>
                        ))}
                      </select>
                    )}
                  </div>
                ) : (
                  <div>
                    <div style={{ position: 'relative', marginBottom: 8 }}>
                      <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--ink-muted)' }} />
                      <input
                        className="ax-input"
                        style={{ paddingLeft: 32 }}
                        placeholder={t('upload.searchVenue')}
                        value={venueQuery}
                        onChange={(e) => setVenueQuery(e.target.value)}
                        autoFocus
                      />
                    </div>

                    <div className="ax-pill-group" style={{ marginBottom: 8, flexWrap: 'wrap', width: '100%' }}>
                      <button type="button" className={`ax-pill-tab ${venueCatFilter === 0 ? 'active' : ''}`} onClick={() => setVenueCatFilter(0)}>
                        {t('common.all')}
                        <span className={`ax-count-badge ${locations.length === 0 ? 'is-zero' : ''}`}>{locations.length}</span>
                      </button>
                      <button type="button" className={`ax-pill-tab ${venueCatFilter === 2 ? 'active' : ''}`} onClick={() => setVenueCatFilter(2)}>{t('upload.pubsBars')}</button>
                      <button type="button" className={`ax-pill-tab ${venueCatFilter === 1 ? 'active' : ''}`} onClick={() => setVenueCatFilter(1)}>{t('upload.clubsLive')}</button>
                      <button type="button" className={`ax-pill-tab ${venueCatFilter === 4 ? 'active' : ''}`} onClick={() => setVenueCatFilter(4)}>{t('upload.openAir')}</button>
                      <button type="button" className={`ax-pill-tab ${venueCatFilter === 3 ? 'active' : ''}`} onClick={() => setVenueCatFilter(3)}>{t('upload.balls')}</button>
                    </div>

                    <div className="ax-venue-list">
                      {loadingData ? (
                        <div style={{ padding: 14, textAlign: 'center', fontSize: 12, color: 'var(--ink-muted)' }}>{t('upload.loadingVenues')}</div>
                      ) : (
                        <>
                          {filteredVenues.slice(0, 50).map((loc) => {
                            const evCount = getEventsForVenue(loc).length;
                            return (
                              <button
                                key={loc.id}
                                type="button"
                                className="ax-venue-row"
                                onClick={() => handleSelectVenue(loc)}
                              >
                                <div style={{ textAlign: 'left', minWidth: 0, flex: 1 }}>
                                  <div style={{ fontWeight: 700, fontSize: 13 }}>{loc.name}</div>
                                  <div style={{ fontSize: 11, color: 'var(--ink-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                    {loc.address || 'Luxembourg'} · {t(`cat.${loc.categoryId}`) || CATEGORIES[loc.categoryId] || 'Venue'}
                                  </div>
                                </div>
                                {evCount > 0 ? (
                                  <span className="mono ax-venue-ev-badge">{evCount} {evCount === 1 ? t('common.event') : t('common.events')}</span>
                                ) : (
                                  <span className="mono" style={{ fontSize: 10, color: 'var(--ink-muted)' }}>{t('upload.dateArrow')}</span>
                                )}
                              </button>
                            );
                          })}

                          {venueQuery.trim().length >= 2 && !exactVenueMatch && (
                            <button
                              type="button"
                              className="ax-venue-row ax-venue-add-row"
                              onClick={() => handleSelectCustomVenue(venueQuery)}
                            >
                              <Plus size={14} color="var(--crimson)" />
                              <span>
                                <strong>"{venueQuery.trim()}"</strong> {t('upload.addVenue')}
                              </span>
                            </button>
                          )}

                          {filteredVenues.length === 0 && venueQuery.trim().length < 2 && (
                            <div style={{ padding: 14, textAlign: 'center', fontSize: 12, color: 'var(--ink-muted)' }}>
                              {t('upload.noVenues')}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* STEP 2: MATCHED EVENTS (IF ANY) OR DATE PICKER */}
              {selectedVenue && (
                <div className="ax-upload-step">
                  <div className="ax-upload-step-head">
                    <span className="ax-step-num">2</span>
                    <span>
                      {venueEvents.length > 0
                        ? t('upload.step2Events', { venue: selectedVenue.name })
                        : t('upload.step2Date', { venue: selectedVenue.name })}
                    </span>
                  </div>

                  {venueEvents.length > 0 && (
                    <div className="ax-matched-events-list" style={{ maxHeight: 240, overflowY: 'auto' }}>
                      {venueEvents.slice(0, 25).map((ev) => {
                        const active = targetMode === 'event' && selectedEventId === ev.id;
                        return (
                          <button
                            key={ev.id}
                            type="button"
                            className={`ax-matched-ev-row ${active ? 'active' : ''}`}
                            onClick={() => {
                              setTargetMode('event');
                              setSelectedEventId(ev.id);
                            }}
                          >
                            <img src={ev.thumbUrl || '/assets/events/club-melusina.jpg'} alt={ev.name} />
                            <div style={{ flex: 1, textAlign: 'left', minWidth: 0 }}>
                              <div style={{ fontWeight: 700, fontSize: 12.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {ev.name}
                              </div>
                              <div className="mono" style={{ fontSize: 10.5, color: active ? 'var(--crimson)' : 'var(--ink-muted)' }}>
                                {formatCoolDate(ev.dateKey || tsToIso(ev.eventDate))} · {ev.pictureCount || 0} {t('common.photos')}
                              </div>
                            </div>
                            {active && <Check size={15} color="var(--crimson)" />}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div
                    className={`ax-date-night-box ${targetMode === 'date' ? 'active' : ''}`}
                    onClick={() => setTargetMode('date')}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 700, fontSize: 12.5 }}>
                        <Calendar size={14} color={targetMode === 'date' ? 'var(--crimson)' : 'var(--ink-muted)'} />
                        <span>
                          {venueEvents.length > 0
                            ? t('upload.regularNightEvents')
                            : t('upload.regularNight')}
                        </span>
                      </div>
                      {targetMode === 'date' && <Check size={15} color="var(--crimson)" />}
                    </div>

                    {targetMode === 'date' && (
                      <div style={{ marginTop: 10, display: 'grid', gridTemplateColumns: '1fr 1.5fr', gap: 8 }}>
                        <div>
                          <label style={{ display: 'block', fontSize: 11, fontWeight: 600, marginBottom: 3 }}>{t('upload.date')}</label>
                          <input
                            type="date"
                            className="ax-input"
                            required
                            value={nightDate}
                            onChange={(e) => setNightDate(e.target.value)}
                          />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: 11, fontWeight: 600, marginBottom: 3 }}>
                            {t('upload.nightTitle')} <span style={{ fontWeight: 400, color: 'var(--ink-muted)' }}>({t('common.optional')})</span>
                          </label>
                          <input
                            className="ax-input"
                            placeholder={`${selectedVenue.name} (${formattedNightDate})`}
                            value={nightTitle}
                            onChange={(e) => setNightTitle(e.target.value)}
                          />
                        </div>
                        <div style={{ gridColumn: '1 / -1', fontSize: 11, color: 'var(--ink-muted)' }}>
                          {t('upload.nightHint')}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          {/* STEP 3: PHOTOS */}
          {(lockedEvent || selectedVenue) && (
            <div className="ax-upload-step">
              <div className="ax-upload-step-head">
                <span className="ax-step-num">{lockedEvent ? '1' : '3'}</span>
                <span>{t('upload.step3')}</span>
                <span className="mono" style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--ink-muted)' }}>
                  {files.length} / {MAX_UPLOAD_PHOTOS}
                </span>
              </div>

              <div style={{ padding: 11, border: '1.5px dashed var(--border-strong)', borderRadius: 10, background: 'var(--bg-paper)' }}>
                <input type="file" accept="image/*" multiple disabled={uploading || Boolean(preparing)} onChange={onPickFiles} />
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 7, fontSize: 11.5 }}>
                  <input type="checkbox" checked={stamp} disabled={uploading} onChange={(e) => setStamp(e.target.checked)} />
                  {t('upload.stampLabel')}
                </label>
                {preparing && (
                  <div className="mono" style={{ marginTop: 6, fontSize: 11, color: 'var(--crimson)', fontWeight: 600 }}>
                    Preparéieren… {preparing.done} / {preparing.total}
                  </div>
                )}
              </div>

              {files.length > 0 && (
                <div style={{ marginTop: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 5 }}>
                    <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{t('crop.clickThumb')}</span>
                    {!uploading && (
                      <button
                        type="button"
                        className="ax-btn ax-btn-outline ax-btn-sm"
                        style={{ padding: '2px 7px', fontSize: 10.5 }}
                        onClick={() => setFiles([])}
                      >
                        Alles ewechmaachen
                      </button>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', maxHeight: 170, overflowY: 'auto', paddingRight: 2 }}>
                    {files.map((f, i) => (
                      <div key={`${f.name}-${i}`} style={{ position: 'relative' }}>
                        <button
                          type="button"
                          className="ax-upload-thumb-btn"
                          disabled={uploading}
                          onClick={() => openCropForIdx(i)}
                          title={t('crop.title')}
                        >
                          <img src={f.thumbDataUrl} alt={f.name} />
                          <span className="ax-upload-thumb-badge mono">✥</span>
                        </button>
                        {!uploading && (
                          <button
                            type="button"
                            aria-label="Remove"
                            onClick={() => setFiles((prev) => prev.filter((_, idx) => idx !== i))}
                            style={{
                              position: 'absolute',
                              top: -5,
                              right: -5,
                              width: 18,
                              height: 18,
                              borderRadius: '50%',
                              border: '1px solid #fff',
                              background: '#111114',
                              color: '#fff',
                              fontSize: 11,
                              lineHeight: 1,
                              display: 'grid',
                              placeItems: 'center',
                              cursor: 'pointer',
                              padding: 0
                            }}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 8, marginTop: 8 }}>
                <input className="ax-input" disabled={uploading} placeholder={t('upload.captionPlaceholder')} value={caption} onChange={(e) => setCaption(e.target.value)} />
                <input className="ax-input" disabled={uploading} placeholder={t('upload.timePlaceholder')} value={time} onChange={(e) => setTime(e.target.value)} />
              </div>

              {uploading && uploadProgress && (
                <div style={{ marginTop: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 4 }}>
                    <span style={{ fontWeight: 600 }}>{t('upload.uploading')}</span>
                    <span className="mono" style={{ fontWeight: 700, color: 'var(--crimson)' }}>
                      {uploadProgress.done} / {uploadProgress.total}
                    </span>
                  </div>
                  <div style={{ height: 6, borderRadius: 99, background: 'var(--border)', overflow: 'hidden' }}>
                    <div
                      style={{
                        height: '100%',
                        width: `${Math.round((uploadProgress.done / Math.max(1, uploadProgress.total)) * 100)}%`,
                        background: 'var(--crimson)',
                        transition: 'width 0.18s ease'
                      }}
                    />
                  </div>
                </div>
              )}

              <div style={{ textAlign: 'right', marginTop: 10 }}>
                <button className="ax-btn ax-btn-crimson" disabled={uploading || Boolean(preparing) || files.length === 0}>
                  <Upload size={14} />{' '}
                  {uploading && uploadProgress
                    ? `${t('upload.uploading')} (${uploadProgress.done}/${uploadProgress.total})`
                    : `${files.length || ''} ${t('upload.submitBtn')}`}
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
      {cropIdx >= 0 && cropSrc && (
        <Suspense fallback={null}>
          <ImageCenterModal
            src={cropSrc}
            shape="landscape"
            outputWidth={400}
            outputHeight={300}
            onCancel={() => {
              setCropIdx(-1);
              setCropSrc('');
            }}
            onConfirm={(thumbWebp) => {
              setFiles((prev) =>
                prev.map((item, idx) => (idx === cropIdx ? { ...item, thumbDataUrl: thumbWebp } : item))
              );
              setCropIdx(-1);
              setCropSrc('');
            }}
          />
        </Suspense>
      )}
    </div>,
    document.body
  );
}
