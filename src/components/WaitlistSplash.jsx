import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Lock, RotateCcw } from 'lucide-react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config.js';
import { fetchAgenda, sendMagicLink, verifyEmailOtp, tsToIso } from '../firebase/service.js';
import { formatCoolDate } from '../api.js';
import { trackEvent } from '../analytics.js';
import { useI18n, LanguageSwitcher } from '../i18n.jsx';
import { AlexLogo } from './AlexLogo.jsx';
import { WaitlistBalls } from './WaitlistBalls.jsx';
import { hapticPop } from '../utils/haptics.js';

const MOSAIC_SHEETS = [
  '/assets/mosaic/sheet-1.jpg',
  '/assets/mosaic/sheet-2.jpg',
  '/assets/mosaic/sheet-3.jpg',
  '/assets/mosaic/sheet-4.jpg',
  '/assets/mosaic/sheet-5.jpg'
];

function seededRand(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// Curated outer-ring tile slots around the center card so 2-3 iconic alex.lu "X" teasers
// smoothly illuminate and fade across the background mosaic without getting hidden behind the card.
const X_TEASER_SLOTS = {
  18: { xDuration: '7.5s', xDelay: '-0.8s' },
  29: { xDuration: '8.8s', xDelay: '-3.4s' },
  66: { xDuration: '8.2s', xDelay: '-5.6s' },
  93: { xDuration: '9.4s', xDelay: '-1.9s' },
  115: { xDuration: '8.5s', xDelay: '-6.8s' }
};

function buildMosaicTiles(count = 192) {
  const rand = seededRand(20000526);
  const pool = [];
  for (let s = 0; s < MOSAIC_SHEETS.length; s++) {
    for (let cell = 0; cell < 16; cell++) {
      pool.push({ sheet: MOSAIC_SHEETS[s], col: cell % 4, row: Math.floor(cell / 4) });
    }
  }

  const tiles = [];
  let deck = [];
  for (let i = 0; i < count; i++) {
    if (deck.length === 0) {
      deck = [...pool];
      for (let j = deck.length - 1; j > 0; j--) {
        const k = Math.floor(rand() * (j + 1));
        [deck[j], deck[k]] = [deck[k], deck[j]];
      }
    }
    const pick = deck.pop();
    const variant = i % 3;
    const duration = (6.2 + rand() * 5.8).toFixed(2);
    const delay = (-rand() * 11).toFixed(2);
    const xSlot = X_TEASER_SLOTS[i] || null;
    tiles.push({
      id: i,
      sheet: pick.sheet,
      posX: `${(pick.col * 33.3333).toFixed(4)}%`,
      posY: `${(pick.row * 33.3333).toFixed(4)}%`,
      variant,
      duration: `${duration}s`,
      delay: `${delay}s`,
      xTeaser: xSlot
    });
  }
  return tiles;
}

export function WaitlistSplash({ onSignedIn, onEnterPreview, onOpenLegal, onToast }) {
  const { t } = useI18n();
  const [communityBalls, setCommunityBalls] = useState([]);
  const [agenda, setAgenda] = useState([]);
  const cardRef = useRef(null);

  // Inline passwordless Sign in / Register state (Email -> 6-digit OTP + Magic Link)
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [sentEmail, setSentEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [verifying, setVerifying] = useState(false);

  const mosaicTiles = useMemo(() => buildMosaicTiles(192), []);

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'counters', 'waitlist'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          setCommunityBalls(Array.isArray(d.balls) ? d.balls : []);
        }
      },
      () => {}
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    fetchAgenda(null)
      .then((items) => setAgenda(items || []))
      .catch(() => {});
  }, []);

  async function handleRequestAuth(e) {
    if (e) e.preventDefault();
    const clean = (sentEmail || email).trim().toLowerCase();
    if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      onToast('Gëff eng gülteg Email-Adress an.');
      return;
    }
    setEmail(clean);
    setSending(true);
    try {
      const res = await sendMagicLink(clean);
      setSentEmail(res.email || clean);
      setOtpCode('');
      hapticPop();
      trackEvent('splash-auth-requested');
      onToast(`${t('rail.magicSent')} ${res.email || clean}!`);
    } catch (err) {
      onToast(err.message || 'Error');
    } finally {
      setSending(false);
    }
  }

  async function handleVerifyOtp(e, overrideCode) {
    if (e) e.preventDefault();
    const clean = String(overrideCode ?? otpCode).replace(/\D/g, '').slice(0, 6);
    if (!sentEmail || clean.length !== 6 || verifying) return;
    setVerifying(true);
    try {
      const profile = await verifyEmailOtp(sentEmail, clean);
      hapticPop();
      trackEvent('otp-login-success', { source: 'splash' });
      onSignedIn?.(profile);
    } catch (err) {
      onToast(err.message || 'Error');
    } finally {
      setVerifying(false);
    }
  }

  const tickerEvents = agenda.slice(0, 12);

  return (
    <div className="ax-splash">
      {/* Living Pulsing Mosaic of 192 Candid 35mm Community Tiles */}
      <div className="ax-splash-backdrop" aria-hidden="true">
        <div className="ax-splash-mosaic-wall">
          {mosaicTiles.map((tItem) => (
            <div
              key={tItem.id}
              className={`ax-mosaic-tile ax-mosaic-v${tItem.variant}${tItem.xTeaser ? ' has-x-teaser' : ''}`}
              style={{
                backgroundImage: `url(${tItem.sheet})`,
                backgroundPosition: `${tItem.posX} ${tItem.posY}`,
                animationDuration: tItem.duration,
                animationDelay: tItem.delay
              }}
            >
              {tItem.xTeaser && (
                <div
                  className="ax-mosaic-x-teaser"
                  style={{
                    animationDuration: tItem.xTeaser.xDuration,
                    animationDelay: tItem.xTeaser.xDelay
                  }}
                >
                  <svg viewBox="0 0 64 64" className="ax-mosaic-x-svg" aria-hidden="true">
                    <path
                      d="M11 8 L23 8 L32 23 L41 8 L53 8 L38.5 31.5 L54 56 L41.5 56 L32 40 L22.5 56 L10 56 L25.5 31.5 Z"
                      fill="#e01e24"
                      stroke="#ffffff"
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span className="ax-mosaic-x-label mono">X-RATED</span>
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="ax-splash-wash" />
      </div>

      {/* Bouncing Community Avatar / Initial Balls (above mosaic, below card) */}
      <WaitlistBalls balls={communityBalls} myRefCode="" cardRef={cardRef} />

      {/* Minimal Editorial Top Bar (No redundant top login button — Sign in / Register is centered below) */}
      <header className="ax-splash-topbar">
        <div className="ax-splash-brand">
          <AlexLogo showMeta={false} />
          <span className="ax-splash-slogan">Luxembourg's online community</span>
        </div>

        <div className="ax-splash-top-actions">
          <LanguageSwitcher compact />
          {onEnterPreview && (
            <button
              type="button"
              className="ax-btn ax-btn-dark ax-btn-sm"
              onClick={onEnterPreview}
            >
              {t('splash.preview')}
            </button>
          )}
        </div>
      </header>

      {/* Sober Centered Editorial Gate Card */}
      <main className="ax-splash-center">
        <div ref={cardRef} className="ax-splash-card">
          <div className="ax-splash-meta-row mono">
            <span className="ax-splash-eyebrow">www.alex.lu · EST. 2000</span>
            <span className="ax-splash-counter">
              <span className="ax-splash-dot" />
              <Lock size={11} style={{ marginRight: 2 }} /> {t('splash.membersOnlyBadge')}
            </span>
          </div>

          <h1 className="ax-splash-title">{t('splash.title')}</h1>

          <p className="ax-splash-sub">
            {t('splash.sub')} <strong>alex.lu</strong>.
          </p>

          {!sentEmail ? (
            <form onSubmit={handleRequestAuth} className="ax-splash-form">
              <input
                type="email"
                className="ax-input ax-splash-input"
                placeholder="email@alex.lu"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <button
                type="submit"
                className="ax-btn ax-btn-crimson ax-splash-cta"
                disabled={sending}
              >
                {sending ? t('rail.sendingLink') : <>{t('splash.authCta')} <ArrowRight size={14} /></>}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="ax-splash-otp-box">
              <div className="ax-splash-otp-head">
                <CheckCircle2 size={15} color="var(--live-green)" style={{ flexShrink: 0, marginTop: 1 }} />
                <span>
                  {t('auth.sent1')} <strong>{sentEmail}</strong>
                </span>
              </div>

              <div className="ax-splash-otp-row">
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  autoFocus
                  className="ax-input ax-otp-input"
                  style={{ flex: 1 }}
                  placeholder={t('auth.otpPlaceholder')}
                  value={otpCode}
                  disabled={verifying}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                    setOtpCode(digits);
                    if (digits.length === 6) {
                      handleVerifyOtp(null, digits);
                    }
                  }}
                />
                <button
                  type="submit"
                  className="ax-btn ax-btn-crimson"
                  disabled={verifying || otpCode.length !== 6}
                >
                  {verifying ? t('auth.otpVerifying') : t('auth.otpVerify')}
                </button>
              </div>

              <p className="ax-splash-otp-hint">{t('auth.otpHint')}</p>

              <div className="ax-splash-otp-actions">
                <button
                  type="button"
                  className="ax-link-btn"
                  disabled={sending || verifying}
                  onClick={() => handleRequestAuth(null)}
                >
                  <RotateCcw size={11} style={{ verticalAlign: '-1px', marginRight: 4 }} />
                  {t('splash.resendCode')}
                </button>
                <span style={{ color: 'var(--border-strong)' }}>·</span>
                <button
                  type="button"
                  className="ax-link-btn"
                  disabled={verifying}
                  onClick={() => {
                    setSentEmail('');
                    setOtpCode('');
                  }}
                >
                  {t('rail.otherEmail')}
                </button>
              </div>
            </form>
          )}

          <div className="ax-splash-pillars mono">
            <span>{t('splash.pillars.photos')}</span>
            <span>·</span>
            <span>{t('splash.pillars.venues')}</span>
            <span>·</span>
            <span>{t('splash.pillars.agenda')}</span>
            <span>·</span>
            <span>{t('splash.pillars.singles')}</span>
            <span>·</span>
            <span>{t('splash.pillars.ams')}</span>
          </div>

          <div className="ax-splash-legal-foot">
            {t('splash.inlineConsent')}{' '}
            <button type="button" className="ax-link-btn" onClick={onOpenLegal}>
              {t('splash.legalLink')}
            </button>
          </div>
        </div>
      </main>

      {/* Quiet Editorial Live Luxembourg Agenda Ticker */}
      {tickerEvents.length > 0 && (
        <footer className="ax-splash-ticker-bar">
          <div className="ax-splash-ticker-label mono">AGENDA LU</div>
          <div className="ax-splash-ticker-viewport">
            <div className="ax-splash-ticker-track">
              {[...tickerEvents, ...tickerEvents].map((ev, i) => (
                <div key={`${ev.id}_${i}`} className="ax-splash-ticker-item">
                  {ev.flyerUrl && <img src={ev.flyerUrl} alt="" />}
                  <span className="mono ax-splash-ticker-date">
                    {formatCoolDate(ev.dateKey || tsToIso(ev.startAt))}
                  </span>
                  <strong>{ev.title}</strong>
                  <span className="ax-splash-ticker-where">@ {ev.where}</span>
                </div>
              ))}
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
