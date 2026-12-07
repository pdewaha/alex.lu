import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Share2, Link2, Check, Mail, MessageCircle, ExternalLink } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { shareNative } from '../native/capacitor.js';
import { trackEvent } from '../analytics.js';
import { useI18n } from '../i18n.jsx';

function FacebookIcon({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="#1877f2" aria-hidden="true">
      <path d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.9.3-1.5 1.6-1.5H16.8V5c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3V11H7.5v3h2.6v8h3.4z" />
    </svg>
  );
}

export function ShareButton({
  url,
  title = 'alex.lu',
  text = '',
  variant = 'light',
  label,
  className,
  iconOnly = false,
  iconSize,
  onToast
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const btnRef = useRef(null);
  const menuRef = useRef(null);

  const shareUrl = url || (typeof window !== 'undefined' ? window.location.href : 'https://alex-lu-dev.web.app');
  const shareText = text || title;
  const canNativeShare =
    Capacitor.isNativePlatform() ||
    (typeof navigator !== 'undefined' && typeof navigator.share === 'function');

  function toggleMenu(e) {
    if (e) e.stopPropagation();
    if (!open && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      const menuWidth = 224;
      const estHeight = canNativeShare ? 254 : 216;
      const openUp = rect.bottom + estHeight + 12 > window.innerHeight && rect.top > estHeight;
      const top = openUp ? Math.max(10, rect.top - estHeight - 6) : Math.min(window.innerHeight - estHeight - 10, rect.bottom + 6);
      const left = Math.max(10, Math.min(window.innerWidth - menuWidth - 10, rect.right - menuWidth));
      setPos({ top, left });
    }
    setOpen((o) => !o);
  }

  useEffect(() => {
    if (!open) return;
    const onOutside = (e) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target) &&
        btnRef.current &&
        !btnRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onScroll = () => setOpen(false);
    document.addEventListener('pointerdown', onOutside);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('pointerdown', onOutside);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open]);

  async function handleCopy() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const ta = document.createElement('textarea');
        ta.value = shareUrl;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(true);
      trackEvent('share-click', { channel: 'copy' });
      onToast?.(t('common.linkCopied'));
      setTimeout(() => {
        setCopied(false);
        setOpen(false);
      }, 850);
    } catch {
      onToast?.('Link konnt net kopéiert ginn.');
    }
  }

  function handleWhatsApp() {
    trackEvent('share-click', { channel: 'whatsapp' });
    const waUrl = `https://wa.me/?text=${encodeURIComponent(`${shareText} ${shareUrl}`)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
    setOpen(false);
  }

  function handleFacebook() {
    trackEvent('share-click', { channel: 'facebook' });
    const fbUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}&quote=${encodeURIComponent(shareText)}`;
    window.open(fbUrl, '_blank', 'noopener,noreferrer');
    setOpen(false);
  }

  function handleMail() {
    trackEvent('share-click', { channel: 'email' });
    const mailUrl = `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(`${shareText}\n\n${shareUrl}`)}`;
    window.location.href = mailUrl;
    setOpen(false);
  }

  async function handleNativeShare() {
    try {
      trackEvent('share-click', { channel: 'native' });
      await shareNative({ title, text: shareText, url: shareUrl });
      setOpen(false);
    } catch (err) {
      if (err?.name !== 'AbortError') {
        onToast?.('Deelen ofgebrach.');
      }
    }
  }

  const btnClass =
    className ||
    (variant === 'dark' ? 'ax-btn ax-btn-ghost-dark ax-btn-sm' : 'ax-btn ax-btn-outline ax-btn-sm');

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={btnClass}
        onClick={toggleMenu}
        title="Link deelen (Kopéieren, WhatsApp, Facebook, Email)"
        aria-label={label || t('common.share')}
        aria-expanded={open}
      >
        <Share2 size={iconSize || (iconOnly ? 18 : 13)} /> {!iconOnly && (label || t('common.share'))}
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            className="ax-share-menu"
            role="menu"
            style={{ top: pos.top, left: pos.left }}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="ax-share-url mono" title={shareUrl}>
              {shareUrl.replace(/^https?:\/\//, '')}
            </div>

            <button type="button" className="ax-share-item" onClick={handleCopy}>
              {copied ? <Check size={14} color="#16a34a" /> : <Link2 size={14} />}
              <span>{copied ? t('common.linkCopied') : t('common.copyLink')}</span>
            </button>

            <button type="button" className="ax-share-item" onClick={handleWhatsApp}>
              <MessageCircle size={14} color="#16a34a" />
              <span>WhatsApp</span>
            </button>

            <button type="button" className="ax-share-item" onClick={handleFacebook}>
              <FacebookIcon size={14} />
              <span>Facebook</span>
            </button>

            <button type="button" className="ax-share-item" onClick={handleMail}>
              <Mail size={14} color="var(--crimson)" />
              <span>Email</span>
            </button>

            {canNativeShare && (
              <button type="button" className="ax-share-item" onClick={handleNativeShare}>
                <ExternalLink size={14} />
                <span>{t('common.moreApps')}</span>
              </button>
            )}
          </div>,
          document.body
        )}
    </>
  );
}
