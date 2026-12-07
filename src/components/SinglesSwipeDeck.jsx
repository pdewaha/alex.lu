import React, { useEffect, useRef, useState, useCallback } from 'react';
import { MapPin, Mail, ChevronUp, ChevronDown, Calendar, Sparkles } from 'lucide-react';
import { useLiveAvatar } from './UserAvatar.jsx';
import { MutualVibeModal } from './MutualVibeModal.jsx';
import { reactToProfile } from '../firebase/service.js';
import { useI18n } from '../i18n.jsx';
import { hapticTick, hapticPop, hapticLove } from '../utils/haptics.js';

function SwipeSingleCard({
  user,
  isOnline,
  isCurrent,
  index,
  total,
  showRank,
  myReactions,
  reactingKey,
  burstEmoji,
  showSwipeHint,
  onReact,
  onOpenUser,
  onComposeAms,
  onPrev,
  onNext
}) {
  const { t } = useI18n();
  const avatarUrl = useLiveAvatar(user.uid, user.avatarUrl, user.gender);
  const vibes = [
    { key: 'top', emoji: '🔥', label: t('vibe.top') },
    { key: 'cool', emoji: '😎', label: t('vibe.cool') },
    { key: 'love', emoji: '❤️', label: t('vibe.love') }
  ];

  return (
    <div className="ax-swipe-card-inner">
      <img
        src={avatarUrl}
        alt={user.username}
        className="ax-swipe-card-photo"
        draggable={false}
      />

      <div className="ax-swipe-card-scrim-top" />
      <div className="ax-swipe-card-scrim-bottom" />

      {/* Floating emoji burst when reacting (at tap point on double-tap, center on button) */}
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

      {/* Top metadata bar */}
      <div className="ax-swipe-card-top">
        <div className="ax-swipe-badges">
          {showRank && (
            <span className="ax-chart-rank-pill mono">#{index + 1}</span>
          )}
          {isOnline && (
            <span className="ax-swipe-badge is-online">● {t('common.online')}</span>
          )}
          {(user.goingThisWeekend || user.nextEvent) && (
            <span className="ax-swipe-badge is-going">
              <Calendar size={11} /> {user.nextEvent?.title || t('singles.tabGoing')}
            </span>
          )}
        </div>

        <div className="ax-swipe-top-right">
          <span className="ax-swipe-counter mono">
            {index + 1} / {total}
          </span>
          <button
            type="button"
            className="ax-swipe-icon-btn"
            onClick={(e) => {
              e.stopPropagation();
              onComposeAms(user);
            }}
            title={t('profile.sendAms')}
            aria-label={t('profile.sendAms')}
          >
            <Mail size={16} />
          </button>
        </div>
      </div>

      {/* Subtle right-edge flip buttons (accessibility + quick 1-thumb tap) */}
      {isCurrent && total > 1 && (
        <div className="ax-swipe-nav-arrows">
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
            <ChevronUp size={18} />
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
            <ChevronDown size={18} />
          </button>
        </div>
      )}

      {/* Bottom identity + 3 big tactile reaction buttons */}
      <div className="ax-swipe-card-bottom">
        <div
          className="ax-swipe-identity"
          onClick={(e) => {
            e.stopPropagation();
            onOpenUser(user.uid);
          }}
        >
          <div className="ax-swipe-name-row">
            <h3 className="ax-swipe-name">{user.username}</h3>
            <span className="ax-swipe-age mono">
              {user.age || 22}
              {user.gender === 'f' ? '♀' : user.gender === 'm' ? '♂' : ''}
            </span>
          </div>

          <div className="ax-swipe-meta">
            <span>
              <MapPin size={12} /> {user.homeTown || 'Lëtzebuerg'}
            </span>
            {user.profession && <span>· {user.profession}</span>}
            {Number(user.propsCount || 0) > 0 && (
              <span className="mono">· {user.propsCount} vibes</span>
            )}
          </div>

          {user.bio && (
            <p className="ax-swipe-bio">{user.bio}</p>
          )}
        </div>

        {/* 3 BIG TACTILE REACTION BUTTONS */}
        <div className="ax-swipe-vibe-bar">
          {vibes.map((v) => {
            const reacted = Boolean(myReactions?.[v.key]);
            const busy = reactingKey === `${user.uid}:${v.key}`;
            return (
              <button
                key={v.key}
                type="button"
                className={`ax-swipe-vibe-btn is-${v.key} ${reacted ? 'active' : ''}`}
                disabled={busy}
                onClick={(e) => {
                  e.stopPropagation();
                  onReact(user, v.key, v.emoji);
                }}
              >
                <span className="ax-swipe-vibe-emoji">{v.emoji}</span>
                <span className="ax-swipe-vibe-label">{v.label}</span>
              </button>
            );
          })}
        </div>

        {isCurrent && showSwipeHint && total > 1 && (
          <div className="ax-swipe-hint mono" aria-hidden="true">
            <Sparkles size={11} /> {t('singles.swipeUpHint')}
          </div>
        )}
      </div>
    </div>
  );
}

export function SinglesSwipeDeck({
  users,
  filterKey,
  initialUid,
  showRank = false,
  currentUser,
  onlineUidSet,
  onOpenUser,
  onComposeAms,
  onRequireLogin,
  onToast
}) {
  const { t } = useI18n();
  const [index, setIndex] = useState(0);
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [animState, setAnimState] = useState('idle'); // 'idle' | 'flip-next' | 'flip-prev' | 'snap-back'
  const [showSwipeHint, setShowSwipeHint] = useState(true);
  const [reactedMap, setReactedMap] = useState({});
  const [reactingKey, setReactingKey] = useState('');
  const [burstEmoji, setBurstEmoji] = useState(null);
  const [mutualUser, setMutualUser] = useState(null);

  const deckRef = useRef(null);
  const lastTouchRef = useRef(0);
  const lastTapRef = useRef({ time: 0 });
  const singleTapTimerRef = useRef(null);
  const autoFlipTimerRef = useRef(null);
  const appliedInitialRef = useRef('');
  const dragRef = useRef({
    active: false,
    startY: 0,
    startX: 0,
    startTime: 0,
    moved: false,
    lastY: 0
  });
  const animTimerRef = useRef(null);

  // Reset to top card ONLY when filter changes (not on background presence refreshes!)
  useEffect(() => {
    if (autoFlipTimerRef.current) clearTimeout(autoFlipTimerRef.current);
    if (singleTapTimerRef.current) clearTimeout(singleTapTimerRef.current);
    setIndex(0);
    setDragY(0);
    setAnimState('idle');
    appliedInitialRef.current = '';
  }, [filterKey]);

  // Jump directly to the clicked Top Single when launching from Home
  useEffect(() => {
    if (!initialUid || !users || users.length === 0) return;
    const token = `${filterKey || ''}:${initialUid}`;
    if (appliedInitialRef.current === token) return;
    const foundIdx = users.findIndex((u) => u.uid === initialUid);
    if (foundIdx >= 0) {
      setIndex(foundIdx);
      appliedInitialRef.current = token;
    }
  }, [initialUid, users, filterKey]);

  // Preload next 2 avatars for zero-flicker flips
  useEffect(() => {
    if (!users || users.length <= 1) return;
    [1, 2].forEach((offset) => {
      const u = users[(index + offset) % users.length];
      if (u?.avatarUrl) {
        const img = new Image();
        img.src = u.avatarUrl;
      }
    });
  }, [users, index]);

  useEffect(() => {
    return () => {
      if (animTimerRef.current) clearTimeout(animTimerRef.current);
      if (singleTapTimerRef.current) clearTimeout(singleTapTimerRef.current);
      if (autoFlipTimerRef.current) clearTimeout(autoFlipTimerRef.current);
    };
  }, []);

  const flipNext = useCallback(() => {
    if (!users || users.length <= 1 || animState !== 'idle') return;
    if (autoFlipTimerRef.current) clearTimeout(autoFlipTimerRef.current);
    hapticTick();
    setShowSwipeHint(false);
    setAnimState('flip-next');
    setDragY(0);
    if (animTimerRef.current) clearTimeout(animTimerRef.current);
    animTimerRef.current = setTimeout(() => {
      setIndex((cur) => (cur + 1) % users.length);
      setAnimState('idle');
    }, 230);
  }, [users, animState]);

  const flipPrev = useCallback(() => {
    if (!users || users.length <= 1 || index === 0 || animState !== 'idle') return;
    if (autoFlipTimerRef.current) clearTimeout(autoFlipTimerRef.current);
    hapticTick();
    setShowSwipeHint(false);
    setAnimState('flip-prev');
    setDragY(0);
    if (animTimerRef.current) clearTimeout(animTimerRef.current);
    animTimerRef.current = setTimeout(() => {
      setIndex((cur) => Math.max(0, cur - 1));
      setAnimState('idle');
    }, 230);
  }, [users, index, animState]);

  // Keyboard support (ArrowDown / ArrowUp)
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowDown' || e.key === ' ') {
        if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') return;
        e.preventDefault();
        flipNext();
      } else if (e.key === 'ArrowUp') {
        if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') return;
        e.preventDefault();
        flipPrev();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flipNext, flipPrev]);

  function startDrag(clientX, clientY, target) {
    if (animState !== 'idle') return;
    if (target?.closest('button, a, select, input')) return;
    dragRef.current = {
      active: true,
      startY: clientY,
      startX: clientX,
      startTime: Date.now(),
      moved: false,
      lastY: clientY
    };
    setIsDragging(true);
  }

  function moveDrag(clientY) {
    const d = dragRef.current;
    if (!d.active) return;
    let deltaY = clientY - d.startY;
    d.lastY = clientY;
    if (Math.abs(deltaY) > 6) d.moved = true;
    // Rubber-band resistance when pulling down on the very first card
    if (deltaY > 0 && index === 0) {
      deltaY = deltaY * 0.25;
    }
    setDragY(deltaY);
  }

  function endDrag() {
    const d = dragRef.current;
    if (!d.active) return;
    d.active = false;
    setIsDragging(false);

    const deltaY = d.lastY - d.startY;
    const elapsed = Math.max(16, Date.now() - d.startTime);
    const velocity = Math.abs(deltaY) / elapsed; // px/ms

    if (!d.moved && Math.abs(deltaY) < 10) {
      setDragY(0);
      const curUser = users[index];
      if (!curUser) return;
      const now = Date.now();
      if (now - lastTapRef.current.time < 280) {
        // Double-tap anywhere on the card -> giant ❤️ Love burst right under thumb!
        if (singleTapTimerRef.current) clearTimeout(singleTapTimerRef.current);
        lastTapRef.current.time = 0;
        const rect = deckRef.current?.getBoundingClientRect();
        const relX = rect ? d.startX - rect.left : null;
        const relY = rect ? d.startY - rect.top : null;
        handleReact(curUser, 'love', '❤️', { x: relX, y: relY, fromDoubleTap: true });
      } else {
        lastTapRef.current.time = now;
        if (singleTapTimerRef.current) clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = setTimeout(() => {
          onOpenUser(curUser.uid);
        }, 260);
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

  async function handleReact(targetUser, vibeKey, emoji, opts = {}) {
    if (!currentUser) {
      onRequireLogin?.();
      onToast?.(t('singles.loginToReact'));
      return;
    }
    if (currentUser.uid === targetUser.uid) {
      onToast?.(t('singles.selfReactError'));
      return;
    }
    if (reactedMap[targetUser.uid]?.[vibeKey]) {
      if (opts.fromDoubleTap) {
        hapticLove();
        setBurstEmoji({ emoji: '❤️', id: Date.now(), x: opts.x ?? null, y: opts.y ?? null });
      }
      return;
    }

    const rKey = `${targetUser.uid}:${vibeKey}`;
    const startedAt = Date.now();
    setReactingKey(rKey);
    if (vibeKey === 'love') hapticLove();
    else hapticPop();
    setBurstEmoji({ emoji, id: Date.now(), x: opts.x ?? null, y: opts.y ?? null });
    setReactedMap((prev) => ({
      ...prev,
      [targetUser.uid]: { ...(prev[targetUser.uid] || {}), [vibeKey]: true }
    }));

    try {
      const res = await reactToProfile({ targetUid: targetUser.uid, vibe: vibeKey, currentUser });
      if (res?.isMutual) {
        setMutualUser(targetUser);
      } else if (users.length > 1) {
        // Tinder-style momentum: let user enjoy the big emoji burst, then auto-flip to next single
        const waitMs = Math.max(120, 420 - (Date.now() - startedAt));
        if (autoFlipTimerRef.current) clearTimeout(autoFlipTimerRef.current);
        autoFlipTimerRef.current = setTimeout(() => {
          flipNext();
        }, waitMs);
      }
    } catch (err) {
      setReactedMap((prev) => ({
        ...prev,
        [targetUser.uid]: { ...(prev[targetUser.uid] || {}), [vibeKey]: false }
      }));
      onToast?.(err.message);
    } finally {
      setReactingKey('');
    }
  }

  if (!users || users.length === 0) {
    return (
      <div className="ax-swipe-empty">
        {t('singles.noneFound')}
      </div>
    );
  }

  const safeIdx = Math.min(index, users.length - 1);
  const current = users[safeIdx];
  const nextUser = users.length > 1 ? users[(safeIdx + 1) % users.length] : null;
  const prevUser = safeIdx > 0 ? users[safeIdx - 1] : null;

  const deckHeight = deckRef.current?.clientHeight || 520;
  const upProgress = Math.min(1, Math.max(0, -dragY / (deckHeight * 0.55)));
  const downProgress = Math.min(1, Math.max(0, dragY / (deckHeight * 0.55)));

  // Current card transform
  let currentStyle = {};
  if (animState === 'flip-next') {
    currentStyle = {
      transform: 'translate3d(0, -108%, 0) scale(0.95)',
      opacity: 0.2,
      transition: 'transform 0.23s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.22s ease'
    };
  } else if (animState === 'flip-prev') {
    currentStyle = {
      transform: 'translate3d(0, 14px, 0) scale(0.94)',
      opacity: 0.55,
      transition: 'transform 0.23s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.22s ease'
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

  // Next card peeking behind current
  const nextScale = animState === 'flip-next' ? 1 : 0.94 + upProgress * 0.06;
  const nextOffset = animState === 'flip-next' ? 0 : 14 * (1 - upProgress);
  const nextOpacity = animState === 'flip-next' ? 1 : 0.6 + upProgress * 0.4;
  const nextStyle = {
    transform: `translate3d(0, ${nextOffset}px, 0) scale(${nextScale})`,
    opacity: nextOpacity,
    transition:
      animState === 'flip-next' || animState === 'snap-back'
        ? 'transform 0.23s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.22s ease'
        : 'none'
  };

  // Previous card dropping down from above when pulling down
  const showPrevLayer = Boolean(prevUser && (animState === 'flip-prev' || (isDragging && dragY > 4)));
  const showNextLayer = Boolean(
    nextUser &&
      nextUser.uid !== current.uid &&
      !(showPrevLayer && prevUser && prevUser.uid === nextUser.uid)
  );
  const prevStyle =
    animState === 'flip-prev'
      ? {
          transform: 'translate3d(0, 0, 0)',
          transition: 'transform 0.23s cubic-bezier(0.22, 1, 0.36, 1)'
        }
      : {
          transform: `translate3d(0, calc(-100% + ${Math.max(0, dragY)}px), 0)`,
          transition: 'none'
        };

  return (
    <div
      ref={deckRef}
      className="ax-swipe-deck"
      onTouchStart={(e) => {
        lastTouchRef.current = Date.now();
        const touch = e.touches[0];
        if (touch) startDrag(touch.clientX, touch.clientY, e.target);
      }}
      onTouchMove={(e) => {
        const touch = e.touches[0];
        if (touch) moveDrag(touch.clientY);
      }}
      onTouchEnd={() => {
        lastTouchRef.current = Date.now();
        endDrag();
      }}
      onTouchCancel={() => {
        lastTouchRef.current = Date.now();
        endDrag();
      }}
      onMouseDown={(e) => {
        if (e.button !== 0 || Date.now() - lastTouchRef.current < 600) return;
        startDrag(e.clientX, e.clientY, e.target);
      }}
      onMouseMove={(e) => {
        if (dragRef.current.active) moveDrag(e.clientY);
      }}
      onMouseUp={() => {
        if (Date.now() - lastTouchRef.current < 600) return;
        endDrag();
      }}
      onMouseLeave={() => {
        if (dragRef.current.active) endDrag();
      }}
    >
      {/* Underlying Next Card (peeks smoothly as you swipe up!) */}
      {showNextLayer && (
        <div key={nextUser.uid} className="ax-swipe-card is-behind" style={nextStyle}>
          <SwipeSingleCard
            user={nextUser}
            isOnline={Boolean(onlineUidSet?.has(nextUser.uid))}
            isCurrent={false}
            index={(safeIdx + 1) % users.length}
            total={users.length}
            showRank={showRank}
            myReactions={reactedMap[nextUser.uid]}
            reactingKey=""
            burstEmoji={null}
            showSwipeHint={false}
            onReact={() => {}}
            onOpenUser={() => {}}
            onComposeAms={() => {}}
            onPrev={() => {}}
            onNext={() => {}}
          />
        </div>
      )}

      {/* Active Current Card */}
      <div key={current.uid} className="ax-swipe-card is-current" style={currentStyle}>
        <SwipeSingleCard
          user={current}
          isOnline={Boolean(onlineUidSet?.has(current.uid))}
          isCurrent
          index={safeIdx}
          total={users.length}
          showRank={showRank}
          myReactions={reactedMap[current.uid]}
          reactingKey={reactingKey}
          burstEmoji={burstEmoji}
          showSwipeHint={showSwipeHint}
          onReact={handleReact}
          onOpenUser={onOpenUser}
          onComposeAms={onComposeAms}
          onPrev={flipPrev}
          onNext={flipNext}
        />
      </div>

      {/* Previous Card (drops in cleanly from top when swiping down) */}
      {showPrevLayer && prevUser && (
        <div key={prevUser.uid} className="ax-swipe-card is-prev" style={prevStyle}>
          <SwipeSingleCard
            user={prevUser}
            isOnline={Boolean(onlineUidSet?.has(prevUser.uid))}
            isCurrent={false}
            index={safeIdx - 1}
            total={users.length}
            showRank={showRank}
            myReactions={reactedMap[prevUser.uid]}
            reactingKey=""
            burstEmoji={null}
            showSwipeHint={false}
            onReact={() => {}}
            onOpenUser={() => {}}
            onComposeAms={() => {}}
            onPrev={() => {}}
            onNext={() => {}}
          />
        </div>
      )}

      {mutualUser && (
        <MutualVibeModal
          currentUser={currentUser}
          otherUser={mutualUser}
          onSendAms={onComposeAms}
          onClose={() => {
            setMutualUser(null);
            if (users.length > 1) flipNext();
          }}
        />
      )}
    </div>
  );
}
