import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Mail, Sparkles, X } from 'lucide-react';
import { UserAvatar } from './UserAvatar.jsx';
import { useI18n } from '../i18n.jsx';
import { hapticCelebration } from '../utils/haptics.js';

const CONFETTI = [
  { emoji: '❤️', left: '12%', delay: '0s', dur: '1.8s' },
  { emoji: '🔥', left: '24%', delay: '0.18s', dur: '2.1s' },
  { emoji: '✨', left: '38%', delay: '0.08s', dur: '1.9s' },
  { emoji: '❤️', left: '54%', delay: '0.24s', dur: '2.0s' },
  { emoji: '🎉', left: '68%', delay: '0.12s', dur: '1.85s' },
  { emoji: '✨', left: '82%', delay: '0.28s', dur: '2.15s' }
];

export function MutualVibeModal({ currentUser, otherUser, onSendAms, onClose }) {
  const { t } = useI18n();

  useEffect(() => {
    hapticCelebration();
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!otherUser) return null;

  return createPortal(
    <div className="ax-mutual-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="ax-mutual-card" onClick={(e) => e.stopPropagation()}>
        <div className="ax-mutual-confetti" aria-hidden="true">
          {CONFETTI.map((c, i) => (
            <span
              key={i}
              className="ax-mutual-particle"
              style={{ left: c.left, animationDelay: c.delay, animationDuration: c.dur }}
            >
              {c.emoji}
            </span>
          ))}
        </div>

        <button type="button" className="ax-mutual-close" onClick={onClose} aria-label={t('common.close')}>
          <X size={18} />
        </button>

        <div className="ax-mutual-eyebrow mono">
          <Sparkles size={13} /> {t('mutual.eyebrow')}
        </div>

        <div className="ax-mutual-avatars">
          <div className="ax-mutual-avatar-ring is-left">
            <UserAvatar
              uid={currentUser?.uid}
              fallback={currentUser?.avatarUrl}
              gender={currentUser?.gender}
              alt={currentUser?.username || 'You'}
            />
          </div>
          <div className="ax-mutual-heart-badge" aria-hidden="true">
            ❤️
          </div>
          <div className="ax-mutual-avatar-ring is-right">
            <UserAvatar
              uid={otherUser.uid}
              fallback={otherUser.avatarUrl}
              gender={otherUser.gender}
              alt={otherUser.username}
            />
          </div>
        </div>

        <h2 className="ax-mutual-title">{t('mutual.title')}</h2>
        <p className="ax-mutual-sub">
          {t('mutual.subtitle').replace('{name}', otherUser.displayName || otherUser.username || '')}
        </p>

        <div className="ax-mutual-actions">
          <button
            type="button"
            className="ax-btn ax-btn-crimson ax-mutual-cta"
            onClick={() => {
              onClose?.();
              onSendAms?.(otherUser);
            }}
          >
            <Mail size={16} /> {t('mutual.sendAms')}
          </button>
          <button type="button" className="ax-btn ax-btn-ghost-dark" onClick={onClose}>
            {t('mutual.keepBrowsing')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
