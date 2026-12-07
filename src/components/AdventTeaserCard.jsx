import React, { useEffect, useState } from 'react';
import { ArrowRight, Film, Sparkles } from 'lucide-react';
import './advent.css';

const ADVENT_YEAR = 2026;
const ADVENT_TZ = 'Europe/Luxembourg';
const ADVENT_STORAGE_KEY = `alexlu-adventsfilm-${ADVENT_YEAR}`;

function getLuxDay() {
  const parts = {};
  for (const p of new Intl.DateTimeFormat('en-GB', {
    timeZone: ADVENT_TZ,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric'
  }).formatToParts(new Date())) {
    parts[p.type] = +p.value;
  }
  if (parts.year < ADVENT_YEAR || (parts.year === ADVENT_YEAR && parts.month < 12)) return 0;
  if (parts.year > ADVENT_YEAR || parts.day > 24) return 25;
  return parts.day;
}

function readProgress() {
  try {
    const j = JSON.parse(localStorage.getItem(ADVENT_STORAGE_KEY) || 'null');
    if (j && j.v === 1 && j.doors) {
      let pics = 0;
      for (const k of Object.keys(j.doors)) {
        if (j.doors[k]?.best != null) pics += 1;
      }
      return { pics, doors: j.doors };
    }
  } catch {
    // ignore storage errors
  }
  return { pics: 0, doors: {} };
}

function formatCountdown(ms) {
  let rem = Math.max(0, ms);
  const dd = Math.floor(rem / 864e5);
  rem -= dd * 864e5;
  const hh = Math.floor(rem / 36e5);
  rem -= hh * 36e5;
  const mm = Math.floor(rem / 6e4);
  const ss = Math.floor((rem - mm * 6e4) / 1e3);
  const clock = [hh, mm, ss].map((v) => String(v).padStart(2, '0')).join(':');
  return dd > 0 ? `${dd} ${dd === 1 ? 'Dag' : 'Deeg'}, ${clock}` : clock;
}

export function AdventTeaserCard({ onOpenAdvent }) {
  const [curDay, setCurDay] = useState(() => getLuxDay());
  const [countdown, setCountdown] = useState(() =>
    formatCountdown(Date.UTC(ADVENT_YEAR, 10, 30, 23, 0, 0) - Date.now())
  );
  const [progress, setProgress] = useState(() => readProgress());

  useEffect(() => {
    setProgress(readProgress());
    const targetMs = Date.UTC(ADVENT_YEAR, 10, 30, 23, 0, 0);
    const id = setInterval(() => {
      const nextDay = getLuxDay();
      setCurDay(nextDay);
      if (nextDay === 0) {
        setCountdown(formatCountdown(targetMs - Date.now()));
      }
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const previewNums = curDay === 0 ? [1, 2, 3, 4] : curDay <= 24 ? [Math.max(1, curDay - 1), curDay, Math.min(24, curDay + 1), 24] : [21, 22, 23, 24];
  const uniquePreview = Array.from(new Set(previewNums)).slice(0, 4);
  while (uniquePreview.length < 4) uniquePreview.push(uniquePreview.length + 1);

  const todayPlayed = curDay >= 1 && curDay <= 24 && progress.doors[curDay]?.best != null;

  return (
    <section
      className="ax-advent-teaser"
      onClick={onOpenAdvent}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpenAdvent?.();
        }
      }}
      aria-label="alex.lu Adventsfilm 2026"
    >
      <div className="ax-advent-teaser-inner">
        <div className="ax-advent-teaser-left">
          <div className="ax-advent-mini-frames" aria-hidden="true">
            {uniquePreview.map((d) => {
              const isDone = progress.doors[d]?.best != null;
              const isToday = curDay === d;
              const isOpen = curDay >= d;
              const cls = isDone ? 'is-done' : isToday ? 'is-today' : isOpen ? 'is-open' : '';
              return (
                <span key={d} className={cls}>
                  {d}
                </span>
              );
            })}
          </div>

          <div className="ax-advent-teaser-copy">
            <div className="ax-advent-teaser-eyebrow mono">
              <Film size={12} /> Adventsfilm 2026 · 1.–24. Dez
            </div>
            <h2 className="ax-advent-teaser-title">24 Biller bis Chrëschtdag.</h2>
            <p className="ax-advent-teaser-sub">
              {curDay === 0
                ? 'All Dag geet eng nei 35mm-Dier op mat engem klenge Lëtzebuerger Nostalgie-Spill dohannert.'
                : curDay <= 24
                  ? todayPlayed
                    ? `Dier ${curDay} ass entwéckelt (${progress.pics}/24). Muer waart dat nächst Spill!`
                    : `Dier ${curDay} ass haut op! Spill mat, sammel Punkten & +20 Pünktlech-Bonus.`
                  : `All 24 Dieren sinn op — ${progress.pics}/24 Biller entwéckelt.`}
            </p>
          </div>
        </div>

        <div className="ax-advent-teaser-right">
          {curDay === 0 ? (
            <div className="ax-advent-teaser-cd">
              <small>Start den 1. Dez an</small>
              <strong>{countdown}</strong>
            </div>
          ) : (
            <div className="ax-advent-teaser-cd">
              <small>Däi Film</small>
              <strong>{progress.pics}/24 Biller</strong>
            </div>
          )}

          <span className="ax-btn ax-btn-crimson ax-btn-sm">
            {curDay === 0 ? (
              <>
                Adventsfilm <ArrowRight size={13} />
              </>
            ) : curDay <= 24 && !todayPlayed ? (
              <>
                <Sparkles size={13} /> Dier {curDay} spillen
              </>
            ) : (
              <>
                Opmaachen <ArrowRight size={13} />
              </>
            )}
          </span>
        </div>
      </div>
    </section>
  );
}
