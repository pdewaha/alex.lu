import React, { useEffect, useMemo, useRef, useState } from 'react';

const BALL_PALETTE = [
  '#e01e24', // alex crimson
  '#18181c', // obsidian
  '#d97706', // warm amber
  '#be123c', // club rose
  '#2563eb', // electric cobalt
  '#7c3aed', // nightlife violet
  '#0f766e', // neon teal
  '#b45309'  // burnt gold
];

const TOP_BOUND = 58;
const BOTTOM_RESERVE = 42;
const CARD_PAD = 8;
const MAX_BALLS_CAP = 120;
// Keep total ball surface area <= 11% of truly usable free space so balls drift calmly with zero crowding jitter
const TARGET_FILL_RATIO = 0.11;

function hashCode(str = '') {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function getBaseBallRadius(viewportW) {
  if (viewportW < 480) return 17;
  if (viewportW < 640) return 18;
  if (viewportW < 1100) return 21;
  return 23;
}

/**
 * Compute non-pinching free zones around the waitlist card and the calm maximum ball count
 * that fits comfortably in the available screen area without crowding or 60Hz collision jitter.
 */
function measureFreeSpace(w, h, cardRect) {
  const r = getBaseBallRadius(w);
  const minCorridor = r * 2.6;
  const playLeft = 6;
  const playRight = Math.max(playLeft, w - 6);
  const playTop = TOP_BOUND + 6;
  const playBottom = Math.max(playTop, h - BOTTOM_RESERVE - 6);
  const playW = Math.max(0, playRight - playLeft);
  const playH = Math.max(0, playBottom - playTop);

  const zones = [];

  if (!cardRect || cardRect.width <= 0 || cardRect.height <= 0) {
    if (playW >= minCorridor && playH >= minCorridor) {
      zones.push({
        x1: playLeft + r,
        x2: playRight - r,
        y1: playTop + r,
        y2: playBottom - r,
        area: playW * playH
      });
    }
  } else {
    const cLeft = cardRect.left - CARD_PAD;
    const cRight = cardRect.right + CARD_PAD;
    const cTop = cardRect.top - CARD_PAD;
    const cBottom = cardRect.bottom + CARD_PAD;

    const topGap = Math.max(0, Math.min(playBottom, cTop) - playTop);
    const bottomGap = Math.max(0, playBottom - Math.max(playTop, cBottom));
    const leftGap = Math.max(0, Math.min(playRight, cLeft) - playLeft);
    const rightGap = Math.max(0, playRight - Math.max(playLeft, cRight));

    const midTop = Math.max(playTop, cTop);
    const midBottom = Math.min(playBottom, cBottom);
    const midH = Math.max(0, midBottom - midTop);

    if (topGap >= minCorridor && playW >= minCorridor) {
      zones.push({
        x1: playLeft + r,
        x2: playRight - r,
        y1: playTop + r,
        y2: Math.min(playBottom, cTop) - r,
        area: playW * topGap
      });
    }
    if (bottomGap >= minCorridor && playW >= minCorridor) {
      zones.push({
        x1: playLeft + r,
        x2: playRight - r,
        y1: Math.max(playTop, cBottom) + r,
        y2: playBottom - r,
        area: playW * bottomGap
      });
    }
    if (leftGap >= minCorridor && midH >= r * 2.2) {
      zones.push({
        x1: playLeft + r,
        x2: Math.min(playRight, cLeft) - r,
        y1: midTop + r,
        y2: midBottom - r,
        area: leftGap * midH
      });
    }
    if (rightGap >= minCorridor && midH >= r * 2.2) {
      zones.push({
        x1: Math.max(playLeft, cRight) + r,
        x2: playRight - r,
        y1: midTop + r,
        y2: midBottom - r,
        area: rightGap * midH
      });
    }
  }

  const usableArea = zones.reduce((sum, z) => sum + z.area, 0);
  const ballArea = Math.PI * r * r;
  const rawMax = usableArea > 0 ? Math.floor((usableArea * TARGET_FILL_RATIO) / ballArea) : 0;

  // Hard ceiling by viewport class so small screens always feel serene and airy
  const viewportCap =
    w < 480 ? 12 :
    w < 640 ? 18 :
    w < 1024 ? 38 :
    w < 1440 ? 70 :
    MAX_BALLS_CAP;

  const maxBalls = Math.max(0, Math.min(MAX_BALLS_CAP, viewportCap, rawMax));
  return { r, zones, usableArea, maxBalls };
}

function pickSpawnInZones(zones, seed, fallbackW, fallbackH, r) {
  if (zones.length > 0) {
    const totalArea = zones.reduce((sum, z) => sum + z.area, 0);
    let pick = ((seed * 9301) % 10000) / 10000 * totalArea;
    let zone = zones[zones.length - 1];
    for (const z of zones) {
      pick -= z.area;
      if (pick <= 0) {
        zone = z;
        break;
      }
    }
    const spanX = Math.max(1, zone.x2 - zone.x1);
    const spanY = Math.max(1, zone.y2 - zone.y1);
    const fracX = ((seed * 37) % 997) / 997;
    const fracY = ((seed * 53) % 991) / 991;
    return {
      x: zone.x1 + fracX * spanX,
      y: zone.y1 + fracY * spanY
    };
  }
  return {
    x: r + ((seed * 37) % Math.max(20, fallbackW - r * 2)),
    y: TOP_BOUND + r + ((seed * 53) % Math.max(20, fallbackH - TOP_BOUND - BOTTOM_RESERVE - r * 2))
  };
}

/**
 * 60fps Bouncing Avatar / Initial Balls Layer
 * - Positioned above the 35mm mosaic (z-index: 5) and below the Waiting List card (z-index: 10)
 * - Dynamically scales ball count to actual usable free area around the card so mobile & small screens stay calm
 * - Elastic collisions with viewport edges, other balls, and pinch-safe card perimeter
 * - Pure GPU translate3d updates via refs (zero React re-renders per animation frame)
 */
export function WaitlistBalls({ balls = [], myRefCode = '', cardRef = null }) {
  const containerRef = useRef(null);
  const elMapRef = useRef(new Map());
  const bodiesRef = useRef(new Map());

  const [maxBalls, setMaxBalls] = useState(() => {
    if (typeof window === 'undefined') return 0;
    return measureFreeSpace(window.innerWidth, window.innerHeight, null).maxBalls;
  });

  // Measure actual free space around the waitlist card on mount, resize, and card height changes
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let timer = null;

    const recalc = () => {
      // Avoid recalculating while mobile virtual keyboard temporarily shrinks height on input focus
      const activeTag = document.activeElement?.tagName;
      if (window.innerWidth < 680 && (activeTag === 'INPUT' || activeTag === 'TEXTAREA')) {
        return;
      }
      const rect = cardRef?.current?.getBoundingClientRect?.() || null;
      const { maxBalls: nextMax } = measureFreeSpace(window.innerWidth, window.innerHeight, rect);
      setMaxBalls((prev) => (prev === nextMax ? prev : nextMax));
    };

    const scheduleRecalc = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(recalc, 120);
    };

    // Measure right after initial layout paint so cardRef has its true dimensions
    const rafInit = requestAnimationFrame(recalc);
    window.addEventListener('resize', scheduleRecalc, { passive: true });
    window.addEventListener('orientationchange', scheduleRecalc, { passive: true });

    let ro = null;
    if (typeof ResizeObserver !== 'undefined' && cardRef?.current) {
      ro = new ResizeObserver(scheduleRecalc);
      ro.observe(cardRef.current);
    }

    return () => {
      cancelAnimationFrame(rafInit);
      if (timer) clearTimeout(timer);
      window.removeEventListener('resize', scheduleRecalc);
      window.removeEventListener('orientationchange', scheduleRecalc);
      if (ro) ro.disconnect();
    };
  }, [cardRef]);

  // Prioritize the user's own ball and balls with real avatars when trimming for smaller screens
  const visibleBalls = useMemo(() => {
    if (maxBalls <= 0 || balls.length === 0) return [];
    if (balls.length <= maxBalls) return balls;

    const picked = [];
    const seen = new Set();
    const pushIfNew = (b) => {
      if (!b || seen.has(b.id) || picked.length >= maxBalls) return;
      seen.add(b.id);
      picked.push(b);
    };

    if (myRefCode) {
      const mine = balls.find((b) => b.id === myRefCode);
      if (mine) pushIfNew(mine);
    }
    for (let i = 0; i < balls.length && picked.length < maxBalls; i++) {
      if (balls[i]?.avatarUrl) pushIfNew(balls[i]);
    }
    for (let i = 0; i < balls.length && picked.length < maxBalls; i++) {
      pushIfNew(balls[i]);
    }
    return picked;
  }, [balls, maxBalls, myRefCode]);

  const visibleIdsKey = useMemo(() => visibleBalls.map((b) => b.id).join(','), [visibleBalls]);

  useEffect(() => {
    if (visibleBalls.length === 0) {
      bodiesRef.current.clear();
      return;
    }
    if (typeof window === 'undefined') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

    const w = window.innerWidth;
    const h = window.innerHeight;
    const cardRect = cardRef?.current?.getBoundingClientRect?.() || null;
    const { r: radius, zones } = measureFreeSpace(w, h, cardRect);
    const isMobile = w < 640;

    // Sync physics bodies with incoming balls list (preserve existing positions/velocities!)
    const activeIds = new Set(visibleBalls.map((b) => b.id));
    for (const key of bodiesRef.current.keys()) {
      if (!activeIds.has(key)) bodiesRef.current.delete(key);
    }

    visibleBalls.forEach((b, idx) => {
      const existing = bodiesRef.current.get(b.id);
      if (existing) {
        existing.r = radius;
        return;
      }

      const seed = hashCode(b.id || String(idx));
      const { x, y } = pickSpawnInZones(zones, seed, w, h, radius);
      const angle = ((seed % 360) * Math.PI) / 180;
      const baseSpeed = isMobile ? 20 + (seed % 16) : 30 + (seed % 22);
      bodiesRef.current.set(b.id, {
        id: b.id,
        x,
        y,
        vx: Math.cos(angle) * baseSpeed,
        vy: Math.sin(angle) * baseSpeed,
        targetSpeed: baseSpeed,
        r: radius
      });
    });

    let rafId = 0;
    let lastTs = performance.now();

    function applyTransforms() {
      for (const body of bodiesRef.current.values()) {
        const el = elMapRef.current.get(body.id);
        if (el) {
          el.style.width = `${body.r * 2}px`;
          el.style.height = `${body.r * 2}px`;
          el.style.transform = `translate3d(${(body.x - body.r).toFixed(1)}px, ${(body.y - body.r).toFixed(1)}px, 0)`;
        }
      }
    }

    if (reduced) {
      applyTransforms();
      return;
    }

    function step(now) {
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;

      const curW = window.innerWidth;
      const curH = window.innerHeight;
      const curR = getBaseBallRadius(curW);
      const curMobile = curW < 640;
      const minSpeed = curMobile ? 16 : 24;
      const maxSpeed = curMobile ? 42 : 62;

      const minX = curR + 6;
      const maxX = Math.max(minX, curW - curR - 6);
      const minY = TOP_BOUND + curR + 6;
      const maxY = Math.max(minY, curH - BOTTOM_RESERVE - curR - 6);
      const rect = cardRef?.current?.getBoundingClientRect?.() || null;

      // Expand narrow pinch gutters around the card to the viewport edges so balls never wedge and jitter
      let cardBox = null;
      if (rect && rect.width > 0 && rect.height > 0) {
        const minGap = curR * 2.5;
        const leftGap = (rect.left - CARD_PAD) - 6;
        const rightGap = (curW - 6) - (rect.right + CARD_PAD);
        const topGap = (rect.top - CARD_PAD) - (TOP_BOUND + 6);
        const bottomGap = (curH - BOTTOM_RESERVE - 6) - (rect.bottom + CARD_PAD);

        cardBox = {
          left: leftGap < minGap ? -curR * 4 : rect.left - CARD_PAD,
          right: rightGap < minGap ? curW + curR * 4 : rect.right + CARD_PAD,
          top: topGap < minGap ? -curR * 4 : rect.top - CARD_PAD,
          bottom: bottomGap < minGap ? curH + curR * 4 : rect.bottom + CARD_PAD
        };
      }

      const list = Array.from(bodiesRef.current.values());

      // 1. Move + gentle speed regulation + Wall bounce + Pinch-safe Card perimeter bounce
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        b.r = curR;

        // Gently ease speed back toward calm cruise speed and clamp extremes
        const spd = Math.hypot(b.vx, b.vy);
        if (spd > 0.01) {
          const clamped = Math.max(minSpeed, Math.min(maxSpeed, spd));
          const eased = clamped + ((b.targetSpeed || minSpeed + 8) - clamped) * Math.min(1, dt * 1.5);
          const scale = eased / spd;
          b.vx *= scale;
          b.vy *= scale;
        }

        b.x += b.vx * dt;
        b.y += b.vy * dt;

        if (b.x < minX) {
          b.x = minX;
          b.vx = Math.abs(b.vx);
        } else if (b.x > maxX) {
          b.x = maxX;
          b.vx = -Math.abs(b.vx);
        }

        if (b.y < minY) {
          b.y = minY;
          b.vy = Math.abs(b.vy);
        } else if (b.y > maxY) {
          b.y = maxY;
          b.vy = -Math.abs(b.vy);
        }

        if (cardBox) {
          const { left, right, top, bottom } = cardBox;
          const closestX = Math.max(left, Math.min(b.x, right));
          const closestY = Math.max(top, Math.min(b.y, bottom));
          const dx = b.x - closestX;
          const dy = b.y - closestY;
          const distSq = dx * dx + dy * dy;

          if (distSq < b.r * b.r) {
            if (distSq > 0.0001) {
              const dist = Math.sqrt(distSq);
              const nx = dx / dist;
              const ny = dy / dist;
              const overlap = b.r - dist;
              b.x += nx * overlap;
              b.y += ny * overlap;
              const dot = b.vx * nx + b.vy * ny;
              if (dot < 0) {
                b.vx -= 1.92 * dot * nx;
                b.vy -= 1.92 * dot * ny;
              }
            } else {
              // Inside card box (e.g. after resize or scroll) -> push cleanly toward nearest open edge
              const candidates = [];
              if (left > 0) candidates.push({ d: Math.abs(b.x - left), fn: () => { b.x = left - b.r; b.vx = -Math.abs(b.vx); } });
              if (right < curW) candidates.push({ d: Math.abs(right - b.x), fn: () => { b.x = right + b.r; b.vx = Math.abs(b.vx); } });
              if (top > TOP_BOUND) candidates.push({ d: Math.abs(b.y - top), fn: () => { b.y = top - b.r; b.vy = -Math.abs(b.vy); } });
              if (bottom < curH - BOTTOM_RESERVE) candidates.push({ d: Math.abs(bottom - b.y), fn: () => { b.y = bottom + b.r; b.vy = Math.abs(b.vy); } });
              if (candidates.length > 0) {
                candidates.sort((c1, c2) => c1.d - c2.d);
                candidates[0].fn();
              }
            }
          }
        }
      }

      // 2. Soft elastic Ball-to-Ball collisions
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        for (let j = i + 1; j < list.length; j++) {
          const b = list[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const minDist = a.r + b.r + 3;
          const distSq = dx * dx + dy * dy;
          if (distSq > 0.0001 && distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq);
            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = (minDist - dist) * 0.5;
            a.x -= nx * overlap;
            a.y -= ny * overlap;
            b.x += nx * overlap;
            b.y += ny * overlap;

            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const velAlongNormal = rvx * nx + rvy * ny;
            if (velAlongNormal < 0) {
              const impulse = velAlongNormal * 0.94;
              a.vx += impulse * nx;
              a.vy += impulse * ny;
              b.vx -= impulse * nx;
              b.vy -= impulse * ny;
            }
          }
        }
      }

      applyTransforms();
      rafId = requestAnimationFrame(step);
    }

    applyTransforms();
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [visibleBalls.length, cardRef, visibleIdsKey]);

  if (visibleBalls.length === 0) return null;

  return (
    <div ref={containerRef} className="ax-waitlist-balls-layer" aria-hidden="true">
      {visibleBalls.map((ball, idx) => {
        const color = BALL_PALETTE[hashCode(ball.id || String(idx)) % BALL_PALETTE.length];
        const isMine = Boolean(myRefCode && ball.id === myRefCode);
        return (
          <div
            key={ball.id}
            ref={(el) => {
              if (el) elMapRef.current.set(ball.id, el);
              else elMapRef.current.delete(ball.id);
            }}
            className={`ax-waitlist-ball ${isMine ? 'mine' : ''}`}
            style={{ backgroundColor: color }}
          >
            {ball.avatarUrl ? (
              <img src={ball.avatarUrl} alt="" loading="lazy" decoding="async" />
            ) : (
              <span className="ax-waitlist-ball-initials">
                {String(ball.initials || 'A').slice(0, 2).toUpperCase()}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
