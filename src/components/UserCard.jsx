import React from 'react';
import { Heart, MapPin, Calendar, TrendingUp } from 'lucide-react';
import { UserAvatar, UserName } from './UserAvatar.jsx';
import { useI18n } from '../i18n.jsx';

export function VibeStats({ top = 0, cool = 0, love = 0 }) {
  const { t } = useI18n();
  return (
    <span className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 11, fontWeight: 600, color: 'var(--ink-secondary)' }}>
      <span title={t('vibe.top')}>🔥 {top}</span>
      <span title={t('vibe.cool')}>😎 {cool}</span>
      <span title={t('vibe.love')}>❤️ {love}</span>
    </span>
  );
}

export function UserCard({ user, onlineUidSet, onOpenUser, showGoing = true, rank }) {
  const { t } = useI18n();
  const uid = user.uid || user.visitorUid;
  const isOnline = onlineUidSet ? onlineUidSet.has(uid) : Boolean(user.isOnline);
  const isSingle = Boolean(user.isSingle);
  const avatar = user.avatarUrl || '';
  const goingTo = user.nextEvent || null;

  return (
    <article
      className="ax-user-card"
      onClick={() => onOpenUser(uid)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && onOpenUser(uid)}
    >
      <div className="ax-user-card-media">
        <UserAvatar uid={uid} fallback={avatar} gender={user.gender} alt={user.username} />

        <div style={{ position: 'absolute', top: 8, left: 8, display: 'flex', gap: 5 }}>
          {typeof rank === 'number' && (
            <span className="mono" style={{ background: 'rgba(17,17,20,0.86)', color: '#f59e0b', padding: '2px 7px', borderRadius: 99, fontSize: 11, fontWeight: 700 }}>
              #{rank}
            </span>
          )}
          {isOnline && (
            <span className="ax-tag-pill ax-tag-online" style={{ fontSize: 10 }}>
              ● {t('common.online')}
            </span>
          )}
        </div>

        {isSingle && (
          <span
            className="ax-tag-pill ax-tag-single"
            style={{ position: 'absolute', top: 8, right: 8, fontSize: 10 }}
          >
            <Heart size={10} fill="#fff" /> {t('common.single')}
          </span>
        )}
      </div>

      <div className="ax-user-card-body">
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 6 }}>
          <h4 style={{ fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            <UserName uid={uid} fallback={user.displayName || user.username} />
          </h4>
          <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)', flexShrink: 0 }}>
            {user.age}{user.gender === 'f' ? '♀' : user.gender === 'm' ? '♂' : ''}
          </span>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4, fontSize: 12, color: 'var(--ink-secondary)' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
            <MapPin size={11} /> {user.homeTown || 'Lëtzebuerg'}
          </span>
          {typeof user.rollingViews === 'number' && (
            <span
              className="mono"
              style={{
                fontSize: 13,
                fontWeight: 700,
                color: '#15803d',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '2px 8px',
                borderRadius: 99,
                background: 'rgba(22, 163, 74, 0.08)',
                border: '1px solid rgba(22, 163, 74, 0.24)'
              }}
            >
              <TrendingUp size={14} strokeWidth={2.2} color="var(--live-green)" /> {user.rollingViews}
            </span>
          )}
        </div>

        {showGoing && goingTo && (
          <div
            title={`Dobäi: ${goingTo.title} (${goingTo.where})`}
            style={{
              marginTop: 8,
              padding: '4px 8px',
              borderRadius: 6,
              background: 'var(--bg-paper)',
              border: '1px solid var(--border)',
              fontSize: 11,
              fontWeight: 600,
              color: 'var(--ink)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            }}
          >
            <Calendar size={10} style={{ verticalAlign: -1, marginRight: 4, color: 'var(--crimson)' }} />
            {goingTo.title}
          </div>
        )}
      </div>
    </article>
  );
}
