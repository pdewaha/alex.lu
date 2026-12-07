import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { BellRing, Mail, Flame, Users, X } from 'lucide-react';
import { useI18n } from '../i18n.jsx';
import { enableWebPush } from '../pwa/pwa.js';

export function PushPromptModal({ reason = 'visit', onClose, onEnabled, onToast }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);

  const title =
    reason === 'ams'
      ? t('pushPrompt.titleAms')
      : reason === 'upload'
      ? t('pushPrompt.titleUpload')
      : t('pushPrompt.title');

  const subtitle =
    reason === 'ams'
      ? t('pushPrompt.subAms')
      : reason === 'upload'
      ? t('pushPrompt.subUpload')
      : t('pushPrompt.sub');

  async function handleEnable() {
    if (busy) return;
    setBusy(true);
    try {
      await enableWebPush();
      onToast?.(t('push.enabledToast'));
      onEnabled?.();
    } catch (err) {
      onToast?.(err.message);
      onClose?.();
    } finally {
      setBusy(false);
    }
  }

  return createPortal(
    <div className="ax-modal-backdrop ax-compose-backdrop" onClick={onClose}>
      <div
        className="ax-modal ax-push-prompt-modal"
        style={{ maxWidth: 400 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ax-modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <BellRing size={16} color="#f59e0b" />
            <strong>{t('pushPrompt.eyebrow')}</strong>
          </div>
          <button
            type="button"
            className="ax-btn ax-btn-ghost-dark ax-btn-sm"
            onClick={onClose}
            aria-label={t('common.close')}
          >
            <X size={14} />
          </button>
        </div>

        <div style={{ padding: '18px 18px 16px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ textAlign: 'center' }}>
            <div className="ax-push-prompt-hero-icon" aria-hidden="true">
              <BellRing size={26} color="#ffffff" />
            </div>
            <h3 style={{ fontSize: 19, lineHeight: 1.2, margin: '10px 0 6px' }}>{title}</h3>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
              {subtitle}
            </p>
          </div>

          <div className="ax-push-prompt-perks">
            <div className="ax-push-prompt-perk">
              <Mail size={15} color="var(--crimson)" style={{ flexShrink: 0 }} />
              <span>{t('pushPrompt.perkAms')}</span>
            </div>
            <div className="ax-push-prompt-perk">
              <Flame size={15} color="var(--crimson)" style={{ flexShrink: 0 }} />
              <span>{t('pushPrompt.perkVibes')}</span>
            </div>
            <div className="ax-push-prompt-perk">
              <Users size={15} color="var(--crimson)" style={{ flexShrink: 0 }} />
              <span>{t('pushPrompt.perkFriends')}</span>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 2 }}>
            <button
              type="button"
              className="ax-btn ax-btn-crimson"
              style={{ width: '100%', justifyContent: 'center' }}
              disabled={busy}
              onClick={handleEnable}
            >
              <BellRing size={15} /> {busy ? t('common.loading') : t('pushPrompt.cta')}
            </button>
            <button
              type="button"
              className="ax-btn ax-btn-outline ax-btn-sm"
              style={{ width: '100%', justifyContent: 'center', borderColor: 'transparent', color: 'var(--ink-muted)' }}
              disabled={busy}
              onClick={onClose}
            >
              {t('pushPrompt.later')}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
