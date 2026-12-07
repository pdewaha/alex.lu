import React, { useEffect, useState, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Play,
  Pause,
  Bookmark,
  Tag,
  Flag,
  ArrowLeft,
  Send,
  Camera,
  Eye,
  Shield,
  Trash2,
  MessageCircle,
  X,
  Sparkles,
  Share2
} from 'lucide-react';
import { formatCoolDate, formatTimestamp } from '../api.js';
import {
  fetchPictureDetail,
  togglePictureTag,
  togglePictureAlbum,
  flagPictureTakedown,
  reactToPicture,
  postPictureComment,
  toggleCommentHype,
  modDeletePicture,
  modDeletePictureComment,
  tsToIso
} from '../firebase/service.js';
import { UserCard } from './UserCard.jsx';
import { UserAvatar, UserName } from './UserAvatar.jsx';
import { ShareButton } from './ShareButton.jsx';
import { useI18n } from '../i18n.jsx';
import { hapticTick, hapticPop, hapticLove } from '../utils/haptics.js';

function readReactedVibes(picId) {
  try {
    const raw = localStorage.getItem(`ax_vibes_${picId}`);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveReactedVibes(picId, map) {
  try {
    localStorage.setItem(`ax_vibes_${picId}`, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function MobilePhotoSlide({
  pic,
  isCurrent,
  index,
  total,
  commentsCount,
  isTagged,
  savedInAlbum,
  reactedVibes,
  reactingVibe,
  burstEmoji,
  viewsDelta,
  showSwipeHint,
  staffRole,
  confirmFlag,
  confirmModDel,
  modBusy,
  onBack,
  onOpenUser,
  onReact,
  onOpenComments,
  onToggleTag,
  onToggleAlbum,
  onToast,
  onFlagClick,
  onModDelClick,
  onPrev,
  onNext
}) {
  const { t } = useI18n();
  const tags = Array.isArray(pic.taggedUsers) ? pic.taggedUsers : [];
  const vibes = [
    { key: 'top', emoji: '🔥', label: t('vibe.top'), count: pic.likesTop || 0 },
    { key: 'cool', emoji: '😎', label: t('vibe.cool'), count: pic.likesCool || 0 },
    { key: 'love', emoji: '❤️', label: t('vibe.love'), count: pic.likesLove || 0 }
  ];

  return (
    <div className="ax-photo-slide-inner">
      {/* Ambient blurred backdrop so landscape & portrait photos look rich edge-to-edge */}
      <img
        src={pic.thumbUrl || pic.imgUrl}
        alt=""
        aria-hidden="true"
        className="ax-photo-slide-bg"
        draggable={false}
      />
      <img
        src={pic.imgUrl || pic.thumbUrl}
        alt={pic.caption || pic.eventName}
        className="ax-photo-slide-img"
        draggable={false}
      />
      <div className="ax-photo-slide-scrim-top" />
      <div className="ax-photo-slide-scrim-bottom" />

      {/* Big floating emoji burst on reaction (at tap coordinates on double-tap) */}
      {isCurrent && burstEmoji && (
        <div
          key={burstEmoji.id}
          className="ax-vibe-burst"
          style={burstEmoji.x != null ? { left: `${burstEmoji.x}px`, top: `${burstEmoji.y}px` } : undefined}
          aria-hidden="true"
        >
          {burstEmoji.emoji}
        </div>
      )}

      {/* Top overlay bar */}
      <div className="ax-photo-slide-top">
        <button
          type="button"
          className="ax-photo-top-back"
          onClick={(e) => {
            e.stopPropagation();
            onBack();
          }}
        >
          <ArrowLeft size={16} />
          <span className="ax-photo-top-title">
            <strong>{pic.locationName || pic.eventName}</strong>
            <small className="mono">{pic.takenTime || '01:00'}</small>
          </span>
        </button>

        <div className="ax-photo-top-pills">
          <span className="ax-swipe-counter mono">
            {index + 1} / {total}
          </span>
        </div>
      </div>

      {/* Right-edge floating action rail */}
      {isCurrent && (
        <div className="ax-photo-side-rail">
          <button
            type="button"
            className="ax-photo-rail-btn"
            onClick={(e) => {
              e.stopPropagation();
              onOpenComments();
            }}
            aria-label={t('photo.comments')}
          >
            <MessageCircle size={19} />
            <span className="mono">{commentsCount}</span>
          </button>

          <button
            type="button"
            className={`ax-photo-rail-btn ${isTagged ? 'active' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              onToggleTag();
            }}
            aria-label={isTagged ? t('photo.tagged') : t('photo.tagMe')}
          >
            <Tag size={18} />
          </button>

          <button
            type="button"
            className={`ax-photo-rail-btn ${savedInAlbum ? 'active' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              onToggleAlbum();
            }}
            aria-label={savedInAlbum ? t('photo.inAlbum') : t('common.save')}
          >
            <Bookmark size={18} fill={savedInAlbum ? 'currentColor' : 'none'} />
          </button>

          {isCurrent ? (
            <ShareButton
              className="ax-photo-rail-btn"
              iconOnly
              iconSize={18}
              url={`${window.location.origin}/photo/${encodeURIComponent(pic.id)}`}
              title={`${pic.locationName} — ${pic.eventName} · alex.lu`}
              text={`${pic.locationName} (${pic.eventName}) · alex.lu:`}
              onToast={onToast}
            />
          ) : (
            <button type="button" className="ax-photo-rail-btn" aria-label={t('common.share')}>
              <Share2 size={18} />
            </button>
          )}

          <button
            type="button"
            className={`ax-photo-rail-btn ${confirmFlag ? 'danger' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              onFlagClick();
            }}
            title={confirmFlag ? t('photo.confirmTakedown') : t('photo.takedown')}
            aria-label={t('photo.takedown')}
          >
            <Flag size={16} />
          </button>

          {staffRole?.isModerator && (
            <button
              type="button"
              className={`ax-photo-rail-btn ${confirmModDel ? 'danger' : ''}`}
              disabled={modBusy === 'pic'}
              onClick={(e) => {
                e.stopPropagation();
                onModDelClick();
              }}
              title={confirmModDel ? t('admin.confirmDeleteAccount') : t('admin.deletePhotoPerm')}
              aria-label={t('admin.deletePhotoPerm')}
            >
              {confirmModDel ? <Trash2 size={16} /> : <Shield size={16} color="#f59e0b" />}
            </button>
          )}

          {total > 1 && (
            <div className="ax-photo-mini-arrows">
              <button
                type="button"
                className="ax-swipe-arrow-btn"
                disabled={index === 0}
                onClick={(e) => {
                  e.stopPropagation();
                  onPrev();
                }}
                aria-label="Previous"
              >
                <ChevronUp size={16} />
              </button>
              <button
                type="button"
                className="ax-swipe-arrow-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onNext();
                }}
                aria-label="Next"
              >
                <ChevronDown size={16} />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Bottom caption + tags + 3 BIG reaction buttons */}
      <div className="ax-photo-slide-bottom">
        <div className="ax-photo-slide-meta">
          <div className="ax-photo-mobile-views-kpi mono" title="Rolling 7-Deeg Klicks & Total Klicks">
            <Eye size={20} strokeWidth={2.4} className="ax-stage-views-icon" />
            <span className="ax-photo-kpi-hot">{pic.views7d || 0}</span>
            <span className="ax-photo-kpi-sub">(7d)</span>
            {isCurrent && viewsDelta > 0 && (
              <span className="ax-views-delta-badge is-amber">
                {t('views.newDelta').replace('{n}', String(viewsDelta))}
              </span>
            )}
            <span className="ax-photo-kpi-sep">·</span>
            <span className="ax-photo-kpi-total">{pic.viewsTotal || 0} total</span>
          </div>
          <div className="ax-photo-slide-uploader">
            <Camera size={12} color="#f59e0b" />
            {pic.uploaderUid ? (
              <button
                type="button"
                className="ax-photo-uploader-link"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenUser(pic.uploaderUid);
                }}
              >
                <UserName uid={pic.uploaderUid} fallback={pic.uploaderName} />
              </button>
            ) : (
              <span>{t('photo.officialImport')}</span>
            )}
            <span className="mono" style={{ opacity: 0.72 }}>
              · {formatCoolDate(pic.dateKey || tsToIso(pic.eventDate))}
            </span>
          </div>

          {pic.caption && <p className="ax-photo-slide-caption">“{pic.caption}”</p>}

          {tags.length > 0 && (
            <div className="ax-photo-slide-tags">
              {tags.slice(0, 4).map((tg) => (
                <button
                  key={tg.uid}
                  type="button"
                  className="ax-user-chip"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenUser(tg.uid);
                  }}
                >
                  <UserAvatar uid={tg.uid} fallback={tg.avatarUrl} alt={tg.username} />
                  <UserName uid={tg.uid} fallback={tg.username} />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 3 BIG TACTILE REACTION BUTTONS */}
        <div className="ax-swipe-vibe-bar">
          {vibes.map((v) => {
            const active = Boolean(reactedVibes?.[v.key]);
            return (
              <button
                key={v.key}
                type="button"
                className={`ax-swipe-vibe-btn is-${v.key} ${active ? 'active' : ''}`}
                disabled={reactingVibe === v.key}
                onClick={(e) => {
                  e.stopPropagation();
                  onReact(v.key, v.emoji);
                }}
              >
                <span className="ax-swipe-vibe-emoji">{v.emoji}</span>
                <span className="ax-swipe-vibe-label">
                  {v.label} {v.count > 0 ? `· ${v.count}` : ''}
                </span>
              </button>
            );
          })}
        </div>

        {isCurrent && showSwipeHint && total > 1 && (
          <div className="ax-swipe-hint mono" aria-hidden="true">
            <Sparkles size={11} /> {t('photo.swipeUpHint')}
          </div>
        )}
      </div>
    </div>
  );
}

export function PhotoViewer({
  pictureId,
  currentUser,
  staffRole,
  onlineUidSet,
  onNavigatePicture,
  onOpenEvent,
  onOpenUser,
  onRequireLogin,
  onToast
}) {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [siblings, setSiblings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [slideshow, setSlideshow] = useState(false);
  const [reactedVibes, setReactedVibes] = useState({});
  const [reactingVibe, setReactingVibe] = useState('');
  const [burstEmoji, setBurstEmoji] = useState(null);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmFlag, setConfirmFlag] = useState(false);
  const [confirmModDel, setConfirmModDel] = useState(false);
  const [modBusy, setModBusy] = useState('');

  // Mobile swipe deck state
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [animState, setAnimState] = useState('idle'); // 'idle' | 'flip-next' | 'flip-prev'
  const [showSwipeHint, setShowSwipeHint] = useState(true);
  const [showCommentsSheet, setShowCommentsSheet] = useState(false);
  const [sheetTab, setSheetTab] = useState('comments'); // 'comments' | 'viewers'
  const [viewsDelta, setViewsDelta] = useState(0);

  const deckRef = useRef(null);
  const lastTapRef = useRef({ time: 0 });
  const dragRef = useRef({ active: false, startX: 0, startY: 0, startTime: 0, lastY: 0, moved: false });
  const animTimerRef = useRef(null);
  const loadSeqRef = useRef(0);

  const load = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    try {
      const res = await fetchPictureDetail(pictureId, currentUser);
      if (seq !== loadSeqRef.current) return;
      setData(res);
      if (Array.isArray(res.siblings) && res.siblings.length > 0) {
        setSiblings(res.siblings);
      }
      setReactedVibes(readReactedVibes(res.picture.id));
    } catch (e) {
      if (seq !== loadSeqRef.current) return;
      onToast(e.message);
    } finally {
      if (seq === loadSeqRef.current) {
        setLoading(false);
      }
    }
  }, [pictureId, currentUser, onToast]);

  useEffect(() => {
    setConfirmFlag(false);
    setConfirmModDel(false);
    load();
  }, [load]);

  useEffect(() => {
    return () => {
      if (animTimerRef.current) clearTimeout(animTimerRef.current);
    };
  }, []);

  // Track "+N new" views delta on photos uploaded by the current user
  useEffect(() => {
    const pic = data?.picture;
    if (!pic || !currentUser?.uid || pic.uploaderUid !== currentUser.uid) {
      setViewsDelta(0);
      return;
    }
    const curTotal = Number(pic.viewsTotal || pic.views7d || 0);
    const key = `alex_lu_seen_pic_views_${pic.id}`;
    let timer = null;
    try {
      const raw = localStorage.getItem(key);
      if (raw !== null) {
        const prev = Number(raw);
        if (Number.isFinite(prev) && curTotal > prev) {
          setViewsDelta(curTotal - prev);
        } else {
          setViewsDelta(0);
        }
      } else {
        setViewsDelta(0);
      }
      timer = setTimeout(() => {
        try {
          localStorage.setItem(key, String(curTotal));
        } catch {
          // ignore
        }
      }, 3500);
    } catch {
      // ignore
    }
    return () => {
      if (timer) clearTimeout(timer);
      try {
        localStorage.setItem(key, String(curTotal));
      } catch {
        // ignore
      }
    };
  }, [data?.picture?.id, data?.picture?.viewsTotal, data?.picture?.uploaderUid, currentUser?.uid]);

  // Derive sibling deck list & current index
  const deckPhotos = siblings.length > 0 ? siblings : data?.picture ? [data.picture] : [];
  const rawIdx = data?.picture ? deckPhotos.findIndex((p) => p.id === data.picture.id) : 0;
  const currentIdx = rawIdx >= 0 ? rawIdx : 0;

  // Preload next 2 full-res photos for zero-lag swipes
  useEffect(() => {
    if (deckPhotos.length <= 1) return;
    [1, 2].forEach((offset) => {
      const p = deckPhotos[(currentIdx + offset) % deckPhotos.length];
      if (p?.imgUrl) {
        const img = new Image();
        img.src = p.imgUrl;
      }
    });
  }, [deckPhotos, currentIdx]);

  const commitOptimisticPic = useCallback(
    (targetIdx) => {
      const targetPic = deckPhotos[targetIdx];
      if (!targetPic) return;
      const total = deckPhotos.length;
      const prevId = deckPhotos[(targetIdx - 1 + total) % total]?.id || targetPic.id;
      const nextId = deckPhotos[(targetIdx + 1) % total]?.id || targetPic.id;
      setData((prev) => ({
        picture: targetPic,
        navigation: { prevId, nextId, index: targetIdx, total },
        visitors: prev?.picture?.id === targetPic.id ? prev.visitors : [],
        tags: Array.isArray(targetPic.taggedUsers) ? targetPic.taggedUsers : [],
        isTagged: Boolean(
          currentUser?.uid &&
            Array.isArray(targetPic.taggedUsers) &&
            targetPic.taggedUsers.some((tg) => tg.uid === currentUser.uid)
        ),
        comments: prev?.picture?.id === targetPic.id ? prev.comments : [],
        savedInAlbum: false,
        siblings: deckPhotos
      }));
      setReactedVibes(readReactedVibes(targetPic.id));
      setAnimState('idle');
      onNavigatePicture(targetPic.id, { replace: true });
    },
    [deckPhotos, currentUser, onNavigatePicture]
  );

  const flipNext = useCallback(() => {
    if (deckPhotos.length <= 1 || animState !== 'idle') return;
    const nextIdx = (currentIdx + 1) % deckPhotos.length;
    if (!deckPhotos[nextIdx]) return;
    hapticTick();
    setShowSwipeHint(false);
    setAnimState('flip-next');
    setDragY(0);
    if (animTimerRef.current) clearTimeout(animTimerRef.current);
    animTimerRef.current = setTimeout(() => {
      commitOptimisticPic(nextIdx);
    }, 220);
  }, [deckPhotos, currentIdx, animState, commitOptimisticPic]);

  const flipPrev = useCallback(() => {
    if (deckPhotos.length <= 1 || currentIdx === 0 || animState !== 'idle') return;
    const prevIdx = currentIdx - 1;
    if (!deckPhotos[prevIdx]) return;
    hapticTick();
    setShowSwipeHint(false);
    setAnimState('flip-prev');
    setDragY(0);
    if (animTimerRef.current) clearTimeout(animTimerRef.current);
    animTimerRef.current = setTimeout(() => {
      commitOptimisticPic(prevIdx);
    }, 220);
  }, [deckPhotos, currentIdx, animState, commitOptimisticPic]);

  useEffect(() => {
    const onKey = (e) => {
      if (!data?.navigation || showCommentsSheet) return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === 'ArrowLeft') onNavigatePicture(data.navigation.prevId);
      if (e.key === 'ArrowRight') onNavigatePicture(data.navigation.nextId);
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        flipNext();
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        flipPrev();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [data, showCommentsSheet, onNavigatePicture, flipNext, flipPrev]);

  useEffect(() => {
    if (!slideshow || !data?.navigation) return;
    const timer = setInterval(() => onNavigatePicture(data.navigation.nextId), 3500);
    return () => clearInterval(timer);
  }, [slideshow, data, onNavigatePicture]);

  function startDrag(clientX, clientY, target) {
    if (animState !== 'idle' || showCommentsSheet) return;
    if (target?.closest('button, a, input, textarea')) return;
    dragRef.current = {
      active: true,
      startX: clientX,
      startY: clientY,
      startTime: Date.now(),
      lastY: clientY,
      moved: false
    };
    setIsDragging(true);
  }

  function moveDrag(clientY) {
    const d = dragRef.current;
    if (!d.active) return;
    let deltaY = clientY - d.startY;
    d.lastY = clientY;
    if (Math.abs(deltaY) > 6) d.moved = true;
    if (deltaY > 0 && currentIdx === 0) deltaY *= 0.25;
    setDragY(deltaY);
  }

  function endDrag() {
    const d = dragRef.current;
    if (!d.active) return;
    d.active = false;
    setIsDragging(false);
    const deltaY = d.lastY - d.startY;
    const elapsed = Math.max(16, Date.now() - d.startTime);
    const velocity = Math.abs(deltaY) / elapsed;

    if (!d.moved && Math.abs(deltaY) < 10) {
      setDragY(0);
      const now = Date.now();
      if (now - lastTapRef.current.time < 300) {
        lastTapRef.current.time = 0;
        const rect = deckRef.current?.getBoundingClientRect();
        const relX = rect ? d.startX - rect.left : null;
        const relY = rect ? d.startY - rect.top : null;
        handleReact('love', '❤️', { x: relX, y: relY, fromDoubleTap: true });
      } else {
        lastTapRef.current.time = now;
      }
      return;
    }

    if (deltaY < -52 || (deltaY < -22 && velocity > 0.36)) {
      flipNext();
    } else if ((deltaY > 52 || (deltaY > 22 && velocity > 0.36)) && currentIdx > 0) {
      flipPrev();
    } else {
      setDragY(0);
      if (Math.abs(deltaY) > 2) {
        setAnimState('snap-back');
        if (animTimerRef.current) clearTimeout(animTimerRef.current);
        animTimerRef.current = setTimeout(() => setAnimState('idle'), 220);
      }
    }
  }

  async function handleToggleTag() {
    if (!data) return;
    if (!currentUser) {
      onRequireLogin?.();
      return;
    }
    try {
      const res = await togglePictureTag(data.picture.id, currentUser);
      onToast(res.tagged ? 'Du bass op dëser Foto getaggt! (Dat sinn ech!)' : 'Tag geläscht.');
      load();
    } catch (e) {
      onToast(e.message);
    }
  }

  async function handleToggleAlbum() {
    if (!data) return;
    if (!currentUser) {
      onRequireLogin?.();
      return;
    }
    try {
      const res = await togglePictureAlbum(data.picture, currentUser);
      setData((prev) => (prev ? { ...prev, savedInAlbum: res.saved } : prev));
      onToast(res.saved ? 'Foto an däin Album gespäichert!' : 'Aus däin Album geläscht.');
    } catch (e) {
      onToast(e.message);
    }
  }

  async function handleTakedown() {
    if (!data) return;
    try {
      const res = await flagPictureTakedown(data.picture.id, 'Privatsphär / Foto eraushuelen', currentUser);
      onToast('Foto gouf direkt erausgeholl.');
      onOpenEvent(res.eventId);
    } catch (e) {
      onToast(e.message);
    }
  }

  async function handleModDeletePhoto() {
    if (!data) return;
    setModBusy('pic');
    try {
      const evId = data.picture.eventId;
      await modDeletePicture(data.picture.id);
      onToast(t('admin.modDeleted'));
      onOpenEvent(evId);
    } catch (e) {
      onToast(e.message);
    } finally {
      setModBusy('');
      setConfirmModDel(false);
    }
  }

  async function handleModDeleteComment(commentId) {
    if (!data) return;
    setModBusy(commentId);
    try {
      await modDeletePictureComment(data.picture.id, commentId);
      onToast(t('admin.modDeleted'));
      load();
    } catch (e) {
      onToast(e.message);
    } finally {
      setModBusy('');
    }
  }

  async function handleReact(vibeKey, emojiOverride, opts = {}) {
    if (!data || reactingVibe) return;
    if (!currentUser) {
      onRequireLogin?.();
      onToast(t('singles.loginToReact'));
      return;
    }
    const picId = data.picture.id;
    if (reactedVibes[vibeKey]) {
      if (opts.fromDoubleTap) {
        hapticLove();
        setBurstEmoji({ emoji: '❤️', id: Date.now(), x: opts.x ?? null, y: opts.y ?? null });
      }
      return;
    }
    const field = vibeKey === 'top' ? 'likesTop' : vibeKey === 'cool' ? 'likesCool' : 'likesLove';
    const emoji = emojiOverride || (vibeKey === 'top' ? '🔥' : vibeKey === 'cool' ? '😎' : '❤️');
    setReactingVibe(vibeKey);
    if (vibeKey === 'love') hapticLove();
    else hapticPop();
    setBurstEmoji({ emoji, id: Date.now(), x: opts.x ?? null, y: opts.y ?? null });

    // Optimistic count bump on both active data AND cached sibling entry
    setData((prev) =>
      prev
        ? {
            ...prev,
            picture: {
              ...prev.picture,
              [field]: (prev.picture[field] || 0) + 1,
              vibesTotal: (prev.picture.vibesTotal || 0) + 1
            }
          }
        : prev
    );
    setSiblings((prev) =>
      prev.map((item) =>
        item.id === picId
          ? { ...item, [field]: (item[field] || 0) + 1, vibesTotal: (item.vibesTotal || 0) + 1 }
          : item
      )
    );
    const nextReacted = { ...reactedVibes, [vibeKey]: true };
    setReactedVibes(nextReacted);
    saveReactedVibes(picId, nextReacted);

    try {
      await reactToPicture({ pictureId: picId, vibe: vibeKey, currentUser });
    } catch (err) {
      setData((prev) =>
        prev
          ? {
              ...prev,
              picture: {
                ...prev.picture,
                [field]: Math.max(0, (prev.picture[field] || 1) - 1),
                vibesTotal: Math.max(0, (prev.picture.vibesTotal || 1) - 1)
              }
            }
          : prev
      );
      setSiblings((prev) =>
        prev.map((item) =>
          item.id === picId
            ? {
                ...item,
                [field]: Math.max(0, (item[field] || 1) - 1),
                vibesTotal: Math.max(0, (item.vibesTotal || 1) - 1)
              }
            : item
        )
      );
      const reverted = { ...nextReacted };
      delete reverted[vibeKey];
      setReactedVibes(reverted);
      saveReactedVibes(picId, reverted);
      onToast(err.message);
    } finally {
      setReactingVibe('');
    }
  }

  async function submitComment(e) {
    e.preventDefault();
    if (!comment.trim() || !data) return;
    setSubmitting(true);
    try {
      await postPictureComment({
        pictureId: data.picture.id,
        comment,
        currentUser
      });
      setComment('');
      onToast('Kommentar gepost!');
      load();
    } catch (err) {
      onToast(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading && !data) {
    return <div className="ax-card"><div className="ax-card-body">{t('common.loading')}</div></div>;
  }
  if (!data) return null;

  const { picture, navigation, visitors, tags, isTagged, comments, savedInAlbum } = data;
  const vibeButtons = [
    { key: 'top', emoji: '🔥', label: t('vibe.top'), count: picture.likesTop || 0 },
    { key: 'cool', emoji: '😎', label: t('vibe.cool'), count: picture.likesCool || 0 },
    { key: 'love', emoji: '❤️', label: t('vibe.love'), count: picture.likesLove || 0 }
  ];

  // Mobile deck geometry
  const nextPic = deckPhotos.length > 1 ? deckPhotos[(currentIdx + 1) % deckPhotos.length] : null;
  const prevPic = currentIdx > 0 ? deckPhotos[currentIdx - 1] : null;
  const deckHeight = deckRef.current?.clientHeight || 600;
  const upProgress = Math.min(1, Math.max(0, -dragY / (deckHeight * 0.55)));
  const downProgress = Math.min(1, Math.max(0, dragY / (deckHeight * 0.55)));

  let currentStyle = {};
  if (animState === 'flip-next') {
    currentStyle = {
      transform: 'translate3d(0, -106%, 0) scale(0.95)',
      opacity: 0.25,
      transition: 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease'
    };
  } else if (animState === 'flip-prev') {
    currentStyle = {
      transform: 'translate3d(0, 14px, 0) scale(0.94)',
      opacity: 0.55,
      transition: 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease'
    };
  } else if (isDragging) {
    currentStyle = {
      transform:
        dragY < 0
          ? `translate3d(0, ${dragY}px, 0) scale(${1 - upProgress * 0.04})`
          : `translate3d(0, ${dragY * 0.35}px, 0) scale(${1 - downProgress * 0.03})`,
      transition: 'none'
    };
  } else if (animState === 'snap-back') {
    currentStyle = {
      transform: 'translate3d(0, 0, 0) scale(1)',
      opacity: 1,
      transition: 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease'
    };
  } else {
    currentStyle = {
      transform: 'translate3d(0, 0, 0) scale(1)',
      opacity: 1,
      transition: 'none'
    };
  }

  const nextStyle = {
    transform: `translate3d(0, ${animState === 'flip-next' ? 0 : 14 * (1 - upProgress)}px, 0) scale(${
      animState === 'flip-next' ? 1 : 0.94 + upProgress * 0.06
    })`,
    opacity: animState === 'flip-next' ? 1 : 0.55 + upProgress * 0.45,
    transition:
      animState === 'flip-next' || animState === 'snap-back'
        ? 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease'
        : 'none'
  };

  const showPrevLayer = Boolean(prevPic && (animState === 'flip-prev' || (isDragging && dragY > 4)));
  const showNextLayer = Boolean(
    nextPic &&
      nextPic.id !== picture.id &&
      !(showPrevLayer && prevPic && prevPic.id === nextPic.id)
  );
  const prevStyle =
    animState === 'flip-prev'
      ? { transform: 'translate3d(0, 0, 0)', transition: 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)' }
      : { transform: `translate3d(0, calc(-100% + ${Math.max(0, dragY)}px), 0)`, transition: 'none' };

  return (
    <div>
      {/* ============================================================
          MOBILE FULL-SCREEN SWIPE-TO-FLIP PHOTO VIEWER (<= 680px)
          ============================================================ */}
      {createPortal(
        <div
          ref={deckRef}
          className="ax-photo-mobile-deck"
          onTouchStart={(e) => {
            const touch = e.touches[0];
            if (touch) startDrag(touch.clientX, touch.clientY, e.target);
          }}
          onTouchMove={(e) => {
            const touch = e.touches[0];
            if (touch) moveDrag(touch.clientY);
          }}
          onTouchEnd={endDrag}
          onTouchCancel={endDrag}
        >
          {showNextLayer && (
            <div key={nextPic.id} className="ax-photo-slide is-behind" style={nextStyle}>
              <MobilePhotoSlide
                pic={nextPic}
                isCurrent={false}
                index={(currentIdx + 1) % deckPhotos.length}
                total={deckPhotos.length}
                commentsCount={0}
                isTagged={false}
                savedInAlbum={false}
                reactedVibes={readReactedVibes(nextPic.id)}
                reactingVibe=""
                burstEmoji={null}
                showSwipeHint={false}
                staffRole={staffRole}
                confirmFlag={false}
                confirmModDel={false}
                modBusy=""
                onBack={() => {}}
                onOpenUser={() => {}}
                onReact={() => {}}
                onOpenComments={() => {}}
                onToggleTag={() => {}}
                onToggleAlbum={() => {}}
                onToast={onToast}
                onFlagClick={() => {}}
                onModDelClick={() => {}}
                onPrev={() => {}}
                onNext={() => {}}
              />
            </div>
          )}

          <div key={picture.id} className="ax-photo-slide is-current" style={currentStyle}>
            <MobilePhotoSlide
              pic={picture}
              isCurrent
              index={currentIdx}
              total={deckPhotos.length}
              commentsCount={comments.length}
              isTagged={isTagged}
              savedInAlbum={savedInAlbum}
              reactedVibes={reactedVibes}
              reactingVibe={reactingVibe}
              burstEmoji={burstEmoji}
              viewsDelta={viewsDelta}
              showSwipeHint={showSwipeHint}
              staffRole={staffRole}
              confirmFlag={confirmFlag}
              confirmModDel={confirmModDel}
              modBusy={modBusy}
              onBack={() => onOpenEvent(picture.eventId)}
              onOpenUser={onOpenUser}
              onReact={handleReact}
              onOpenComments={() => {
                setSheetTab('comments');
                setShowCommentsSheet(true);
              }}
              onToggleTag={handleToggleTag}
              onToggleAlbum={handleToggleAlbum}
              onToast={onToast}
              onFlagClick={() => {
                if (!confirmFlag) {
                  setConfirmFlag(true);
                  onToast(t('photo.confirmTakedown'));
                } else {
                  handleTakedown();
                }
              }}
              onModDelClick={() => {
                if (!confirmModDel) {
                  setConfirmModDel(true);
                  onToast(t('admin.confirmDeleteAccount'));
                } else {
                  handleModDeletePhoto();
                }
              }}
              onPrev={flipPrev}
              onNext={flipNext}
            />
          </div>

          {showPrevLayer && prevPic && (
            <div key={prevPic.id} className="ax-photo-slide is-prev" style={prevStyle}>
              <MobilePhotoSlide
                pic={prevPic}
                isCurrent={false}
                index={currentIdx - 1}
                total={deckPhotos.length}
                commentsCount={0}
                isTagged={false}
                savedInAlbum={false}
                reactedVibes={readReactedVibes(prevPic.id)}
                reactingVibe=""
                burstEmoji={null}
                showSwipeHint={false}
                staffRole={staffRole}
                confirmFlag={false}
                confirmModDel={false}
                modBusy=""
                onBack={() => {}}
                onOpenUser={() => {}}
                onReact={() => {}}
                onOpenComments={() => {}}
                onToggleTag={() => {}}
                onToggleAlbum={() => {}}
                onToast={onToast}
                onFlagClick={() => {}}
                onModDelClick={() => {}}
                onPrev={() => {}}
                onNext={() => {}}
              />
            </div>
          )}

          {/* Slide-up Comments & Viewers Bottom Sheet */}
          {showCommentsSheet && (
            <div className="ax-photo-sheet-backdrop" onClick={() => setShowCommentsSheet(false)}>
              <div className="ax-photo-sheet" onClick={(e) => e.stopPropagation()}>
                <div className="ax-photo-sheet-head">
                  <div className="ax-pill-group" style={{ width: 'auto', borderBottom: 'none' }}>
                    <button
                      type="button"
                      className={`ax-pill-tab ${sheetTab === 'comments' ? 'active' : ''}`}
                      onClick={() => setSheetTab('comments')}
                    >
                      {t('photo.comments')} ({comments.length})
                    </button>
                    <button
                      type="button"
                      className={`ax-pill-tab ${sheetTab === 'viewers' ? 'active' : ''}`}
                      onClick={() => setSheetTab('viewers')}
                    >
                      {t('photo.recentViewers')} ({visitors.length})
                    </button>
                  </div>
                  <button
                    type="button"
                    className="ax-btn ax-btn-outline ax-btn-sm"
                    style={{ minHeight: 32, padding: '4px 8px' }}
                    onClick={() => setShowCommentsSheet(false)}
                    aria-label={t('common.close')}
                  >
                    <X size={15} />
                  </button>
                </div>

                <div className="ax-photo-sheet-body">
                  {sheetTab === 'comments' ? (
                    <>
                      {currentUser ? (
                        <form onSubmit={submitComment} style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                          <input
                            className="ax-input"
                            value={comment}
                            onChange={(e) => setComment(e.target.value)}
                            placeholder={t('photo.commentPlaceholder')}
                          />
                          <button className="ax-btn ax-btn-crimson" disabled={submitting}>
                            <Send size={14} />
                          </button>
                        </form>
                      ) : (
                        <button
                          type="button"
                          className="ax-btn ax-btn-crimson ax-btn-sm"
                          style={{ width: '100%', justifyContent: 'center', marginBottom: 12 }}
                          onClick={() => {
                            setShowCommentsSheet(false);
                            onRequireLogin?.();
                          }}
                        >
                          {t('common.login')}
                        </button>
                      )}

                      {comments.length === 0 ? (
                        <div style={{ textAlign: 'center', padding: 18, color: 'var(--ink-muted)' }}>
                          {t('photo.noComments')}
                        </div>
                      ) : (
                        comments.map((c) => {
                          const hypeUids = Array.isArray(c.hypeUids) ? c.hypeUids : [];
                          const isHyped = Boolean(currentUser?.uid && hypeUids.includes(currentUser.uid));
                          return (
                            <div key={c.id} className="ax-shout-row">
                              <UserAvatar
                                uid={c.authorUid}
                                fallback={c.authorAvatar}
                                alt={c.authorName}
                                onClick={() => {
                                  setShowCommentsSheet(false);
                                  onOpenUser(c.authorUid);
                                }}
                                style={{ width: 34, height: 34, borderRadius: '50%', objectFit: 'cover', cursor: 'pointer', flexShrink: 0 }}
                              />
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                  <a
                                    onClick={() => {
                                      setShowCommentsSheet(false);
                                      onOpenUser(c.authorUid);
                                    }}
                                  >
                                    <UserName uid={c.authorUid} fallback={c.authorName} />
                                  </a>
                                  <span className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)', marginLeft: 'auto' }}>
                                    {formatTimestamp(tsToIso(c.createdAt))}
                                  </span>
                                </div>
                                <div className="ax-shout-msg-row">
                                  <div className="ax-shout-msg-text">{c.comment}</div>
                                  <button
                                    type="button"
                                    className={`ax-hype-btn ${isHyped ? 'active' : ''}`}
                                    onClick={async () => {
                                      if (!currentUser) return onRequireLogin?.();
                                      const nextUids = isHyped
                                        ? hypeUids.filter((u) => u !== currentUser.uid)
                                        : [...hypeUids, currentUser.uid];
                                      setData((prev) =>
                                        prev
                                          ? {
                                              ...prev,
                                              comments: prev.comments.map((item) =>
                                                item.id === c.id ? { ...item, hypeUids: nextUids } : item
                                              )
                                            }
                                          : prev
                                      );
                                      try {
                                        await toggleCommentHype(['pictures', data.picture.id, 'comments', c.id], isHyped, currentUser);
                                      } catch (err) {
                                        onToast(err.message);
                                        load();
                                      }
                                    }}
                                  >
                                    <span>🔥</span>
                                    <span>{hypeUids.length > 0 ? hypeUids.length : 'Hype'}</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </>
                  ) : visitors.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: 18, color: 'var(--ink-muted)' }}>
                      {t('photo.noViewers')}
                    </div>
                  ) : (
                    <div className="ax-user-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
                      {visitors.map((v) => (
                        <UserCard
                          key={v.uid}
                          user={v}
                          onlineUidSet={onlineUidSet}
                          onOpenUser={(uid) => {
                            setShowCommentsSheet(false);
                            onOpenUser(uid);
                          }}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>,
        document.body
      )}

      {/* ============================================================
          DESKTOP EDITORIAL PHOTO VIEWER (> 680px)
          ============================================================ */}
      <div className="ax-photo-desktop-view">
        <div className="ax-card dark">
          <div className="ax-card-head">
            <div>
              <span className="ax-section-eyebrow" style={{ color: '#f59e0b' }}>
                35MM FRAME #{String(picture.seq || picture.id).padStart(3, '0')} · {navigation.index}/{navigation.total} · {picture.takenTime || '01:00'}
              </span>
              <h2 className="ax-card-title" style={{ color: '#fff' }}>
                {picture.locationName} — {picture.eventName}
              </h2>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="ax-btn ax-btn-ghost-dark ax-btn-sm" onClick={() => setSlideshow((s) => !s)}>
                {slideshow ? <><Pause size={13} /> {t('photo.stop')}</> : <><Play size={13} /> {t('photo.slideshow')}</>}
              </button>
              <button className="ax-btn ax-btn-crimson ax-btn-sm" onClick={() => onOpenEvent(picture.eventId)}>
                <ArrowLeft size={13} /> {t('photo.eventGallery')}
              </button>
            </div>
          </div>

          <div className="ax-card-body" style={{ padding: 12 }}>
            <div className="ax-stage">
              <img src={picture.imgUrl} alt={picture.caption || picture.eventName} />
              {navigation.total > 1 && (
                <>
                  <button className="ax-stage-nav prev" onClick={() => onNavigatePicture(navigation.prevId)} title="Viregt (←)">
                    <ChevronLeft size={20} />
                  </button>
                  <button className="ax-stage-nav next" onClick={() => onNavigatePicture(navigation.nextId)} title="Nächst (→)">
                    <ChevronRight size={20} />
                  </button>
                </>
              )}
              <div className="ax-stage-views-pill mono" title="Rolling 7-Deeg Klicks & Total Klicks">
                <Eye size={24} strokeWidth={2.4} className="ax-stage-views-icon" />
                <span className="ax-stage-views-hot">{picture.views7d || 0}</span>
                <span className="ax-stage-views-sub">(7d)</span>
                {viewsDelta > 0 && (
                  <span className="ax-views-delta-badge is-amber">
                    {t('views.newDelta').replace('{n}', String(viewsDelta))}
                  </span>
                )}
                <span className="ax-stage-views-sep">·</span>
                <span className="ax-stage-views-total">{picture.viewsTotal || 0} total</span>
              </div>
            </div>

            {picture.caption && (
              <div style={{ marginTop: 10, fontSize: 14, fontWeight: 500, color: '#f4f4f5' }}>
                “{picture.caption}”
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginTop: 12, paddingTop: 10, borderTop: '1px solid #27272a' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', fontSize: 12, color: '#a1a1aa' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Camera size={13} color="#f59e0b" />
                  {picture.uploaderUid ? (
                    <a onClick={() => onOpenUser(picture.uploaderUid)} style={{ color: '#fff' }}>
                      <UserName uid={picture.uploaderUid} fallback={picture.uploaderName} />
                    </a>
                  ) : (
                    <strong style={{ color: '#fff' }}>{t('photo.officialImport')}</strong>
                  )}
                </span>
                <span className="mono">{formatCoolDate(picture.dateKey || tsToIso(picture.eventDate))}</span>
              </div>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <ShareButton
                  variant="dark"
                  url={`${window.location.origin}/photo/${encodeURIComponent(picture.id)}`}
                  title={`${picture.locationName} — ${picture.eventName} · alex.lu`}
                  text={`${picture.locationName} (${picture.eventName}) · alex.lu:`}
                  onToast={onToast}
                />
                <button className={`ax-btn ax-btn-sm ${isTagged ? 'ax-btn-crimson' : 'ax-btn-ghost-dark'}`} onClick={handleToggleTag}>
                  <Tag size={13} /> {isTagged ? t('photo.tagged') : t('photo.tagMe')}
                </button>
                <button className={`ax-btn ax-btn-sm ${savedInAlbum ? 'ax-btn-crimson' : 'ax-btn-ghost-dark'}`} onClick={handleToggleAlbum}>
                  <Bookmark size={13} /> {savedInAlbum ? t('photo.inAlbum') : t('common.save')}
                </button>
                {!confirmFlag ? (
                  <button className="ax-btn ax-btn-ghost-dark ax-btn-sm" onClick={() => setConfirmFlag(true)}>
                    <Flag size={13} /> {t('photo.takedown')}
                  </button>
                ) : (
                  <button className="ax-btn ax-btn-crimson ax-btn-sm" onClick={handleTakedown}>
                    {t('photo.confirmTakedown')}
                  </button>
                )}
                {staffRole?.isModerator && (
                  !confirmModDel ? (
                    <button
                      type="button"
                      className="ax-btn ax-btn-sm"
                      style={{ background: '#7f1d1d', color: '#fff', borderColor: '#ef4444' }}
                      onClick={() => setConfirmModDel(true)}
                    >
                      <Shield size={13} /> {t('admin.deletePhotoPerm')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="ax-btn ax-btn-crimson ax-btn-sm"
                      disabled={modBusy === 'pic'}
                      onClick={handleModDeletePhoto}
                    >
                      <Trash2 size={13} /> {t('admin.confirmDeleteAccount')}
                    </button>
                  )
                )}
              </div>
            </div>

            {tags.length > 0 && (
              <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 12 }}>
                <span className="mono" style={{ color: '#a1a1aa', fontSize: 11 }}>{t('photo.onThisPhoto')}</span>
                {tags.map((tg) => (
                  <button key={tg.uid} className="ax-user-chip" onClick={() => onOpenUser(tg.uid)}>
                    <UserAvatar uid={tg.uid} fallback={tg.avatarUrl} alt={tg.username} />
                    <UserName uid={tg.uid} fallback={tg.username} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="ax-bento-main">
          <div className="ax-card">
            <div className="ax-card-head">
              <div>
                <span className="ax-section-eyebrow">Community Vibes</span>
                <h3 className="ax-card-title">
                  {t('photo.comments')}
                  <span className={`ax-count-badge ${comments.length === 0 ? 'is-zero' : ''}`}>{comments.length}</span>
                </h3>
              </div>
              <div className="ax-vibe-btn-group">
                {vibeButtons.map((vb) => {
                  const active = Boolean(reactedVibes[vb.key]);
                  return (
                    <button
                      key={vb.key}
                      type="button"
                      className={`ax-vibe-btn ${active ? 'active' : ''}`}
                      disabled={reactingVibe === vb.key}
                      onClick={() => handleReact(vb.key, vb.emoji)}
                      title={vb.label}
                    >
                      <span>{vb.emoji}</span>
                      <span>{vb.label}</span>
                      <span className="ax-vibe-count mono">{vb.count}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="ax-card-body">
              {currentUser ? (
                <form onSubmit={submitComment} style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
                  <input
                    className="ax-input"
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder={t('photo.commentPlaceholder')}
                  />
                  <button className="ax-btn ax-btn-crimson" disabled={submitting}>
                    <Send size={13} /> {t('common.post')}
                  </button>
                </form>
              ) : (
                <div style={{ marginBottom: 12, color: 'var(--ink-muted)', fontSize: 12.5 }}>
                  {t('photo.loginToComment')}
                </div>
              )}

              {comments.length === 0 ? (
                <div style={{ color: 'var(--ink-muted)' }}>{t('photo.noComments')}</div>
              ) : (
                comments.map((c) => {
                  const hypeUids = Array.isArray(c.hypeUids) ? c.hypeUids : [];
                  const isHyped = Boolean(currentUser?.uid && hypeUids.includes(currentUser.uid));
                  return (
                    <div key={c.id} className="ax-shout-row">
                      <UserAvatar
                        uid={c.authorUid}
                        fallback={c.authorAvatar}
                        alt={c.authorName}
                        onClick={() => onOpenUser(c.authorUid)}
                        style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover', cursor: 'pointer', flexShrink: 0 }}
                      />
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <a onClick={() => onOpenUser(c.authorUid)}>
                            <UserName uid={c.authorUid} fallback={c.authorName} />
                          </a>
                          <span className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)', marginLeft: 'auto' }}>{formatTimestamp(tsToIso(c.createdAt))}</span>
                          {staffRole?.isModerator && (
                            <button
                              type="button"
                              className="ax-mod-inline-btn"
                              disabled={modBusy === c.id}
                              onClick={() => handleModDeleteComment(c.id)}
                              title="Mod: Delete comment"
                            >
                              <Trash2 size={10} />
                            </button>
                          )}
                        </div>
                        <div className="ax-shout-msg-row">
                          <div className="ax-shout-msg-text">{c.comment}</div>
                          <button
                            type="button"
                            className={`ax-hype-btn ${isHyped ? 'active' : ''}`}
                            onClick={async () => {
                              if (!currentUser) return onToast(t('photo.loginToComment'));
                              const nextUids = isHyped
                                ? hypeUids.filter((u) => u !== currentUser.uid)
                                : [...hypeUids, currentUser.uid];
                              setData((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      comments: prev.comments.map((item) =>
                                        item.id === c.id ? { ...item, hypeUids: nextUids } : item
                                      )
                                    }
                                  : prev
                              );
                              try {
                                await toggleCommentHype(['pictures', data.picture.id, 'comments', c.id], isHyped, currentUser);
                              } catch (err) {
                                onToast(err.message);
                                load();
                              }
                            }}
                            title="Hype"
                          >
                            <span>🔥</span>
                            <span>{hypeUids.length > 0 ? hypeUids.length : 'Hype'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="ax-card">
            <div className="ax-card-head">
              <div>
                <span className="ax-section-eyebrow">Live</span>
                <h3 className="ax-card-title">
                  {t('photo.recentViewers')}
                  <span className={`ax-count-badge ${visitors.length === 0 ? 'is-zero' : ''}`}>{visitors.length}</span>
                </h3>
              </div>
            </div>
            <div className="ax-card-body">
              {visitors.length === 0 ? (
                <div style={{ color: 'var(--ink-muted)' }}>{t('photo.noViewers')}</div>
              ) : (
                <div className="ax-user-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))' }}>
                  {visitors.map((v) => (
                    <UserCard key={v.uid} user={v} onlineUidSet={onlineUidSet} onOpenUser={onOpenUser} />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
