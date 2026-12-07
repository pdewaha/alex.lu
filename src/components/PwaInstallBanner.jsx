import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Share, PlusSquare, X, Smartphone, CheckCircle2 } from 'lucide-react';
import { useI18n } from '../i18n.jsx';
import {
  isNativeCapacitor,
  isStandalonePwa,
  isIosDevice,
  isMobileDevice,
  subscribeInstallPrompt,
  triggerNativeInstallPrompt
} from '../pwa/pwa.js';

const DISMISS_KEY = 'alex_lu_pwa_banner_dismissed_at';
const DISMISS_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

function isRecentlyDismissed() {
  try {
    const ts = Number(localStorage.getItem(DISMISS_KEY) || '0');
    return ts > 0 && Date.now() - ts < DISMISS_TTL_MS;
  } catch {
    return false;
  }
}

export function PwaInstallBanner({ onToast }) {
  const { t } = useI18n();
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [dismissed, setDismissed] = useState(() => isRecentlyDismissed());
  const [showIosGuide, setShowIosGuide] = useState(false);

  const isNative = isNativeCapacitor();
  const isStandalone = isStandalonePwa();
  const isIos = isIosDevice();
  const isMobile = isMobileDevice();

  useEffect(() => {
    if (isNative || isStandalone || !isMobile) return undefined;
    return subscribeInstallPrompt(setDeferredPrompt);
  }, [isNative, isStandalone, isMobile]);

  if (isNative || isStandalone || !isMobile) return null;

  const canShowAndroidInstall = Boolean(deferredPrompt);
  const canShowIosInstall = isIos;

  if (dismissed || (!canShowAndroidInstall && !canShowIosInstall)) {
    return null;
  }

  function handleDismiss() {
    setDismissed(true);
    setShowIosGuide(false);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // ignore
    }
  }

  async function handleInstallClick() {
    if (canShowAndroidInstall) {
      const choice = await triggerNativeInstallPrompt();
      if (choice?.outcome === 'accepted') {
        onToast?.(t('pwa.installedToast'));
      }
      return;
    }
    if (canShowIosInstall) {
      setShowIosGuide(true);
    }
  }

  return createPortal(
    <>
      <div className="ax-pwa-banner" role="region" aria-label={t('pwa.installTitle')}>
        <div className="ax-pwa-banner-left">
          <img
            src="/icons/icon-192.png?v=3"
            alt="alex.lu"
            className="ax-pwa-banner-icon"
          />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="ax-pwa-banner-title">{t('pwa.installTitle')}</div>
            <div className="ax-pwa-banner-sub">{t('pwa.installSub')}</div>
          </div>
        </div>
        <div className="ax-pwa-banner-actions">
          <button
            type="button"
            className="ax-btn ax-btn-crimson ax-btn-sm ax-pwa-install-btn"
            onClick={handleInstallClick}
          >
            <Download size={12} /> {t('pwa.installBtn')}
          </button>
          <button
            type="button"
            className="ax-pwa-dismiss"
            onClick={handleDismiss}
            aria-label={t('common.close')}
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {showIosGuide && (
        <div
          className="ax-modal-backdrop ax-compose-backdrop"
          onClick={() => setShowIosGuide(false)}
        >
          <div
            className="ax-modal"
            style={{ maxWidth: 400 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ax-modal-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Smartphone size={15} color="#e01e24" />
                <strong>{t('pwa.iosTitle')}</strong>
              </div>
              <button
                type="button"
                className="ax-btn ax-btn-ghost-dark ax-btn-sm"
                onClick={() => setShowIosGuide(false)}
              >
                <X size={14} />
              </button>
            </div>

            <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="ax-pwa-ios-step">
                <span className="ax-step-num">1</span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Share size={15} color="var(--crimson)" /> {t('pwa.iosStep1Title')}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--ink-secondary)', marginTop: 2 }}>
                    {t('pwa.iosStep1')}
                  </div>
                </div>
              </div>

              <div className="ax-pwa-ios-step">
                <span className="ax-step-num">2</span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <PlusSquare size={15} color="var(--crimson)" /> {t('pwa.iosStep2Title')}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--ink-secondary)', marginTop: 2 }}>
                    {t('pwa.iosStep2')}
                  </div>
                </div>
              </div>

              <div className="ax-pwa-ios-note">
                <CheckCircle2 size={14} color="#16a34a" style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{t('pwa.iosPushNote')}</span>
              </div>

              <button
                type="button"
                className="ax-btn ax-btn-dark"
                style={{ width: '100%' }}
                onClick={() => setShowIosGuide(false)}
              >
                {t('common.close')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>,
    document.body
  );
}
