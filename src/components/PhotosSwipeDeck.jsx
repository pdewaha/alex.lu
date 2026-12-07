import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Camera,
  Eye,
  MessageCircle,
  ChevronUp,
  ChevronDown,
  Sparkles,
  ExternalLink
} from 'lucide-react';
import { formatCoolDate } from '../api.js';
import { reactToPicture, tsToIso } from '../firebase/service.js';
import { ShareButton } from './ShareButton.jsx';
import { useI18n } from '../i18n.jsx';
import { hapticTick, hapticPop, hapticLove } from '../utils/haptics.js';

function readReactedVibes(picId) {
  try {
    const raw = localStorage.getItem(`alex_lu_pic_vibes_${picId}`);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveReactedVibes(picId, map) {
  try {
    localStorage.setItem(`alex_lu_pic_vibes_${picId}`, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function ChartPhotoSlide({
  pic,
  isCurrent,
  index,
  total,
  days,
  reactedVibes,
  reactingVibe,
  burstEmoji,
  showSwipeHint,
  onOpenPicture,
  onOpenEvent,
  onOpenUser,
  onReact,
  onPrev,
  onNext,
  onToast
}) {
  const { t } = useI18n();
  const vibes = [
    { key: 'top', emoji: '🔥', label: t('vibe.top'), count: pic.likesTop || 0 },
    { key: 'cool', emoji: '😎', label: t('vibe.cool'), count: pic.likesCool || 0 },
    { key: 'love', emoji: '❤️', label: t('vibe.love'), count: pic.likesLove || 0 }
  ];

  const viewsWindow = pic.rollingViews ?? pic.views7d ?? 0;

  return (
    <div className="ax-photo-slide-inner">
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

      {/* Top overlay: #rank + event name + slide counter */}
      <div className="ax-photo-slide-top">
        <button
          type="button"
          className="ax-photo-top-back"
          onClick={(e) => {
            e.stopPropagation();
            if (pic.eventId) onOpenEvent?.(pic.eventId);
            else onOpenPicture?.(pic.id);
          }}
        >
          <span className="ax-chart-rank-pill mono">#{index + 1}</span>
          <span className="ax-photo-top-title">
            <strong>{pic.eventName || pic.locationName}</strong>
            <small className="mono">{pic.locationName}</small>
          </span>
        </button>

        <div className="ax-photo-top-pills">
          <span className="ax-swipe-counter mono">
            {index + 1} / {total}
          </span>
        </div>
      </div>

      {/* Right-edge action rail */}
      {isCurrent && (
        <div className="ax-photo-side-rail">
          <button
            type="button"
            className="ax-photo-rail-btn"
            onClick={(e) => {
              e.stopPropagation();
              onOpenPicture?.(pic.id);
            }}
            aria-label={t('photo.comments')}
            title={t('photo.comments')}
          >
            <MessageCircle size={19} />
          </button>

          <ShareButton
            className="ax-photo-rail-btn"
            iconOnly
            iconSize={18}
            url={`${window.location.origin}/photo/${encodeURIComponent(pic.id)}`}
            title={`${pic.locationName} — ${pic.eventName} · alex.lu`}
            text={`${pic.locationName} (${pic.eventName}) · alex.lu:`}
            onToast={onToast}
          />

          {pic.eventId && (
            <button
              type="button"
              className="ax-photo-rail-btn"
              onClick={(e) => {
                e.stopPropagation();
                onOpenEvent?.(pic.eventId);
              }}
              aria-label={t('photo.eventGallery')}
              title={t('photo.eventGallery')}
            >
              <ExternalLink size={17} />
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

      {/* Bottom Seen KPI + caption + 3 BIG reaction buttons */}
      <div className="ax-photo-slide-bottom">
        <div className="ax-photo-slide-meta">
          <div className="ax-photo-mobile-views-kpi mono">
            <Eye size={20} strokeWidth={2.4} className="ax-stage-views-icon" />
            <span className="ax-photo-kpi-hot">{viewsWindow}</span>
            <span className="ax-photo-kpi-sub">({days || 7}d)</span>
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
                  onOpenUser?.(pic.uploaderUid);
                }}
              >
                @{pic.uploaderName}
              </button>
            ) : (
              <span>{t('photo.officialImport')}</span>
            )}
            <span className="mono" style={{ opacity: 0.72 }}>
              · {formatCoolDate(pic.dateKey || tsToIso(pic.eventDate))}
            </span>
          </div>

          {pic.caption && <p className="ax-photo-slide-caption">“{pic.caption}”</p>}
        </div>

        <div className="ax-swipe-vibe-bar">
          {vibes.map((v) => {
            const reacted = Boolean(reactedVibes?.[v.key]);
            const busy = reactingVibe === v.key;
            return (
              <button
                key={v.key}
                type="button"
                className={`ax-swipe-vibe-btn is-${v.key} ${reacted ? 'active' : ''}`}
                disabled={busy}
                onClick={(e) => {
                  e.stopPropagation();
                  onReact(pic, v.key, v.emoji);
                }}
              >
                <span className="ax-swipe-vibe-emoji">{v.emoji}</span>
                <span className="ax-swipe-vibe-label">
                  {v.label}
                  {v.count > 0 ? ` · ${v.count}` : ''}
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

export function PhotosSwipeDeck({
  photos,
  days = 7,
  filterKey,
  initialPicId,
  currentUser,
  onOpenPicture,
  onOpenEvent,
  onOpenUser,
  onRequireLogin,
  onToast
}) {
  const { t } = useI18n();
  const [localPhotos, setLocalPhotos] = useState(photos || []);
  const [index, setIndex] = useState(0);
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [animState, setAnimState] = useState('idle');
  const [showSwipeHint, setShowSwipeHint] = useState(true);
  const [reactedByPic, setReactedByPic] = useState({});
  const [reactingVibe, setReactingVibe] = useState('');
  const [burstEmoji, setBurstEmoji] = useState(null);

  const deckRef = useRef(null);
  const lastTapRef = useRef({ time: 0 });
  const appliedInitialRef = useRef('');
  const dragRef = useRef({ active: false, startX: 0, startY: 0, startTime: 0, lastY: 0, moved: false });
  const animTimerRef = useRef(null);

  useEffect(() => {
    setLocalPhotos(photos || []);
  }, [photos]);

  useEffect(() => {
    setIndex(0);
    setDragY(0);
    setAnimState('idle');
    appliedInitialRef.current = '';
  }, [filterKey]);

  // Jump directly to the clicked Top Photo when launching from Home
  useEffect(() => {
    if (!initialPicId || !localPhotos.length) return;
    const token = `${filterKey || ''}:${initialPicId}`;
    if (appliedInitialRef.current === token) return;
    const foundIdx = localPhotos.findIndex((p) => p.id === initialPicId);
    if (foundIdx >= 0) {
      setIndex(foundIdx);
      appliedInitialRef.current = token;
    }
  }, [initialPicId, localPhotos, filterKey]);

  // Preload next 2 full-res photos
  useEffect(() => {
    if (localPhotos.length <= 1) return;
    [1, 2].forEach((offset) => {
      const p = localPhotos[(index + offset) % localPhotos.length];
      if (p?.imgUrl) {
        const img = new Image();
        img.src = p.imgUrl;
      }
    });
  }, [localPhotos, index]);

  useEffect(() => {
    return () => {
      if (animTimerRef.current) clearTimeout(animTimerRef.current);
    };
  }, []);

  const flipNext = useCallback(() => {
    if (localPhotos.length <= 1 || animState !== 'idle') return;
    hapticTick();
    setShowSwipeHint(false);
    setAnimState('flip-next');
    setDragY(0);
    if (animTimerRef.current) clearTimeout(animTimerRef.current);
    animTimerRef.current = setTimeout(() => {
      setIndex((cur) => (cur + 1) % localPhotos.length);
      setAnimState('idle');
    }, 220);
  }, [localPhotos.length, animState]);

  const flipPrev = useCallback(() => {
    if (localPhotos.length <= 1 || index === 0 || animState !== 'idle') return;
    hapticTick();
    setShowSwipeHint(false);
    setAnimState('flip-prev');
    setDragY(0);
    if (animTimerRef.current) clearTimeout(animTimerRef.current);
    animTimerRef.current = setTimeout(() => {
      setIndex((cur) => Math.max(0, cur - 1));
      setAnimState('idle');
    }, 220);
  }, [localPhotos.length, index, animState]);

  async function handleReact(pic, vibeKey, emoji, opts = {}) {
    if (!pic || reactingVibe) return;
    if (!currentUser) {
      onRequireLogin?.();
      onToast?.(t('singles.loginToReact'));
      return;
    }
    const existing = reactedByPic[pic.id] || readReactedVibes(pic.id);
    if (existing[vibeKey]) {
      if (opts.fromDoubleTap) {
        hapticLove();
        setBurstEmoji({ emoji: '❤️', id: Date.now(), x: opts.x ?? null, y: opts.y ?? null });
      }
      return;
    }
    const field = vibeKey === 'top' ? 'likesTop' : vibeKey === 'cool' ? 'likesCool' : 'likesLove';
    setReactingVibe(vibeKey);
    if (vibeKey === 'love') hapticLove();
    else hapticPop();
    setBurstEmoji({ emoji, id: Date.now(), x: opts.x ?? null, y: opts.y ?? null });

    const nextMap = { ...existing, [vibeKey]: true };
    setReactedByPic((prev) => ({ ...prev, [pic.id]: nextMap }));
    saveReactedVibes(pic.id, nextMap);
    setLocalPhotos((prev) =>
      prev.map((item) =>
        item.id === pic.id
          ? { ...item, [field]: (item[field] || 0) + 1, vibesTotal: (item.vibesTotal || 0) + 1 }
          : item
      )
    );

    try {
      await reactToPicture({ pictureId: pic.id, vibe: vibeKey, currentUser });
    } catch (err) {
      const reverted = { ...nextMap };
      delete reverted[vibeKey];
      setReactedByPic((prev) => ({ ...prev, [pic.id]: reverted }));
      saveReactedVibes(pic.id, reverted);
      setLocalPhotos((prev) =>
        prev.map((item) =>
          item.id === pic.id
            ? {
                ...item,
                [field]: Math.max(0, (item[field] || 1) - 1),
                vibesTotal: Math.max(0, (item.vibesTotal || 1) - 1)
              }
            : item
        )
      );
      onToast?.(err.message);
    } finally {
      setReactingVibe('');
    }
  }

  function startDrag(clientX, clientY, target) {
    if (animState !== 'idle') return;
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
    if (deltaY > 0 && index === 0) deltaY *= 0.25;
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
      const curPic = localPhotos[index];
      if (!curPic) return;
      const now = Date.now();
      if (now - lastTapRef.current.time < 300) {
        lastTapRef.current.time = 0;
        const rect = deckRef.current?.getBoundingClientRect();
        const relX = rect ? d.startX - rect.left : null;
        const relY = rect ? d.startY - rect.top : null;
        handleReact(curPic, 'love', '❤️', { x: relX, y: relY, fromDoubleTap: true });
      } else {
        lastTapRef.current.time = now;
      }
      return;
    }

    if (deltaY < -52 || (deltaY < -22 && velocity > 0.36)) {
      flipNext();
    } else if ((deltaY > 52 || (deltaY > 22 && velocity > 0.36)) && index > 0) {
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

  if (!localPhotos || localPhotos.length === 0) {
    return <div className="ax-swipe-empty">{t('common.loading')}</div>;
  }

  const safeIdx = Math.min(index, localPhotos.length - 1);
  const current = localPhotos[safeIdx];
  const nextPic = localPhotos.length > 1 ? localPhotos[(safeIdx + 1) % localPhotos.length] : null;
  const prevPic = safeIdx > 0 ? localPhotos[safeIdx - 1] : null;

  const deckHeight = deckRef.current?.clientHeight || 560;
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
      nextPic.id !== current.id &&
      !(showPrevLayer && prevPic && prevPic.id === nextPic.id)
  );
  const prevStyle =
    animState === 'flip-prev'
      ? { transform: 'translate3d(0, 0, 0)', transition: 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)' }
      : { transform: `translate3d(0, calc(-100% + ${Math.max(0, dragY)}px), 0)`, transition: 'none' };

  return (
    <div
      ref={deckRef}
      className="ax-swipe-deck ax-chart-photo-deck"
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
          <ChartPhotoSlide
            pic={nextPic}
            isCurrent={false}
            index={(safeIdx + 1) % localPhotos.length}
            total={localPhotos.length}
            days={days}
            reactedVibes={reactedByPic[nextPic.id] || readReactedVibes(nextPic.id)}
            reactingVibe=""
            burstEmoji={null}
            showSwipeHint={false}
            onOpenPicture={() => {}}
            onOpenEvent={() => {}}
            onOpenUser={() => {}}
            onReact={() => {}}
            onPrev={() => {}}
            onNext={() => {}}
            onToast={onToast}
          />
        </div>
      )}

      <div key={current.id} className="ax-photo-slide is-current" style={currentStyle}>
        <ChartPhotoSlide
          pic={current}
          isCurrent
          index={safeIdx}
          total={localPhotos.length}
          days={days}
          reactedVibes={reactedByPic[current.id] || readReactedVibes(current.id)}
          reactingVibe={reactingVibe}
          burstEmoji={burstEmoji}
          showSwipeHint={showSwipeHint}
          onOpenPicture={onOpenPicture}
          onOpenEvent={onOpenEvent}
          onOpenUser={onOpenUser}
          onReact={handleReact}
          onPrev={flipPrev}
          onNext={flipNext}
          onToast={onToast}
        />
      </div>

      {showPrevLayer && prevPic && (
        <div key={prevPic.id} className="ax-photo-slide is-prev" style={prevStyle}>
          <ChartPhotoSlide
            pic={prevPic}
            isCurrent={false}
            index={safeIdx - 1}
            total={localPhotos.length}
            days={days}
            reactedVibes={reactedByPic[prevPic.id] || readReactedVibes(prevPic.id)}
            reactingVibe=""
            burstEmoji={null}
            showSwipeHint={false}
            onOpenPicture={() => {}}
            onOpenEvent={() => {}}
            onOpenUser={() => {}}
            onReact={() => {}}
            onPrev={() => {}}
            onNext={() => {}}
            onToast={onToast}
          />
        </div>
      )}
    </div>
  );
}
