import React, { useEffect, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Mail,
  UserPlus,
  UserMinus,
  Heart,
  MapPin,
  Briefcase,
  Calendar,
  TrendingUp,
  Send,
  Edit3,
  Shield,
  Trash2,
  ImageOff,
  X
} from 'lucide-react';
import { formatCoolDate, formatTimestamp, formatOnlineDuration } from '../api.js';
import {
  fetchSuspectProfile,
  updateFriendship,
  reactToProfile,
  postVibeComment,
  postGuestbookEntry,
  answerGuestbookEntry,
  toggleCommentHype,
  modClearUserAvatar,
  modDeleteUser,
  modDeleteGuestbookEntry,
  modDeleteProfileProp,
  modDeletePicture,
  tsToIso
} from '../firebase/service.js';
import { UserCard } from './UserCard.jsx';
import { UserAvatar, UserName } from './UserAvatar.jsx';
import { ShareButton } from './ShareButton.jsx';
import { MutualVibeModal } from './MutualVibeModal.jsx';
import { useI18n } from '../i18n.jsx';
import { hapticLove, hapticPop } from '../utils/haptics.js';

export function SuspectSheet({
  userId,
  currentUser,
  staffRole,
  presence,
  onOpenUser,
  onOpenPicture,
  onOpenAgenda,
  onComposeAms,
  onEditProfile,
  onAccountDeleted,
  onRefreshMeta,
  onToast
}) {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('infos');
  const [reactingVibe, setReactingVibe] = useState('');
  const [commentText, setCommentText] = useState('');
  const [gbText, setGbText] = useState('');
  const [replyDrafts, setReplyDrafts] = useState({});
  const [modBusy, setModBusy] = useState('');
  const [confirmModDelUser, setConfirmModDelUser] = useState(false);
  const [mutualUser, setMutualUser] = useState(null);
  const [viewsDelta, setViewsDelta] = useState(0);
  const [showAvatarLightbox, setShowAvatarLightbox] = useState(false);

  useEffect(() => {
    setShowAvatarLightbox(false);
  }, [userId]);

  useEffect(() => {
    if (!showAvatarLightbox) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setShowAvatarLightbox(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showAvatarLightbox]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await fetchSuspectProfile(userId, currentUser));
    } catch (e) {
      onToast(e.message);
    } finally {
      setLoading(false);
    }
  }, [userId, currentUser, onToast]);

  useEffect(() => {
    setTab('infos');
    setViewsDelta(0);
    load();
  }, [load]);

  // Track "+N new" views delta since last time the owner visited their own profile
  useEffect(() => {
    if (!data?.user || !currentUser?.uid || data.user.uid !== currentUser.uid) {
      setViewsDelta(0);
      return;
    }
    const uid = data.user.uid;
    const currentViews = Number(data.user.views7d || 0);
    const key = `alex_lu_seen_profile_views_${uid}`;
    let timer = null;
    try {
      const raw = localStorage.getItem(key);
      if (raw !== null) {
        const prev = Number(raw);
        if (Number.isFinite(prev) && currentViews > prev) {
          setViewsDelta(currentViews - prev);
        } else {
          setViewsDelta(0);
        }
      } else {
        setViewsDelta(0);
      }
      timer = setTimeout(() => {
        try {
          localStorage.setItem(key, String(currentViews));
        } catch {
          // ignore
        }
      }, 3500);
    } catch {
      // ignore
    }
    return () => {
      if (timer) clearTimeout(timer);
      try {
        localStorage.setItem(key, String(currentViews));
      } catch {
        // ignore
      }
    };
  }, [data?.user?.uid, data?.user?.views7d, currentUser?.uid]);

  async function handleFriendAction() {
    if (!data) return;
    try {
      const action = data.friendStatus === 'friend' || data.friendStatus === 'outgoing' ? 'remove' : 'add';
      const nextStatus = await updateFriendship(data.user, action, currentUser);
      setData((prev) => ({ ...prev, friendStatus: nextStatus }));
      onToast(
        nextStatus === 'none'
          ? 'Aus der Friendlist geläscht.'
          : nextStatus === 'friend'
          ? 'Frendschaft ugeholl!'
          : 'Frendschafts-Ufro geschéckt!'
      );
      onRefreshMeta();
    } catch (e) {
      onToast(e.message);
    }
  }

  async function handleReactProfile(vibeKey) {
    if (!data || reactingVibe) return;
    if (!currentUser) {
      onToast('Log dech uewen riets per Magic Link an fir ze liken.');
      return;
    }
    if (currentUser.uid === data.user.uid) {
      onToast('Du kanns dengem eegene Profil keng Reaktioun ginn.');
      return;
    }
    if (data.myReactions?.[vibeKey]) {
      onToast('Du hues dës Reaktioun scho ginn!');
      return;
    }

    setReactingVibe(vibeKey);
    if (vibeKey === 'love') hapticLove();
    else hapticPop();
    // Optimistically update counts + immediately add/highlight current user in Fans list
    setData((prev) => {
      if (!prev) return prev;
      const nextCounts = {
        ...(prev.reactionCounts || { top: 0, cool: 0, love: 0 }),
        [vibeKey]: ((prev.reactionCounts && prev.reactionCounts[vibeKey]) || 0) + 1
      };
      const nextMy = { ...(prev.myReactions || {}), [vibeKey]: true };
      const existingFan = (prev.fans || []).find((f) => f.uid === currentUser.uid);
      const myFanEntry = existingFan
        ? {
            ...existingFan,
            reactions: Array.from(new Set([...(existingFan.reactions || []), vibeKey]))
          }
        : {
            uid: currentUser.uid,
            username: currentUser.displayName || currentUser.username,
            displayName: currentUser.displayName || currentUser.username,
            avatarUrl: currentUser.avatarUrl || '',
            age: currentUser.age || 22,
            gender: currentUser.gender || '-',
            isSingle: Boolean(currentUser.isSingle),
            reactions: [vibeKey]
          };
      const nextFans = [myFanEntry, ...(prev.fans || []).filter((f) => f.uid !== currentUser.uid)];
      return {
        ...prev,
        reactionCounts: nextCounts,
        myReactions: nextMy,
        fans: nextFans
      };
    });

    try {
      const res = await reactToProfile({ targetUid: data.user.uid, vibe: vibeKey, currentUser });
      if (res?.isMutual) {
        setMutualUser(data.user);
      }
    } catch (err) {
      onToast(err.message);
      load();
    } finally {
      setReactingVibe('');
    }
  }

  async function submitComment(e) {
    e.preventDefault();
    if (!commentText.trim() || !data) return;
    try {
      await postVibeComment({
        targetType: 'user',
        targetId: data.user.uid,
        vibe: 'top',
        comment: commentText,
        currentUser
      });
      setCommentText('');
      onToast('Props geschéckt!');
      load();
    } catch (err) {
      onToast(err.message);
    }
  }

  async function submitGuestbook(e) {
    e.preventDefault();
    if (!gbText.trim() || !data) return;
    try {
      await postGuestbookEntry(data.user.uid, gbText, currentUser);
      setGbText('');
      onToast('Am Guestbook gespäichert!');
      load();
    } catch (err) {
      onToast(err.message);
    }
  }

  async function submitReply(entry) {
    const answer = replyDrafts[entry.id];
    if (!answer?.trim() || !data) return;
    try {
      await answerGuestbookEntry(data.user.uid, entry.id, entry.authorUid, answer, currentUser);
      setReplyDrafts((prev) => ({ ...prev, [entry.id]: '' }));
      onToast('Äntwert gespäichert!');
      load();
    } catch (err) {
      onToast(err.message);
    }
  }

  async function handleModClearAvatar() {
    if (!data) return;
    setModBusy('avatar');
    try {
      await modClearUserAvatar(data.user.uid);
      onToast(t('admin.modDeleted'));
      load();
    } catch (err) {
      onToast(err.message);
    } finally {
      setModBusy('');
    }
  }

  async function handleModDeleteUser() {
    if (!data) return;
    setModBusy('user');
    try {
      await modDeleteUser(data.user.uid);
      onToast(t('admin.modDeleted'));
      onRefreshMeta?.();
      onAccountDeleted?.(data.user.uid);
    } catch (err) {
      onToast(err.message);
    } finally {
      setModBusy('');
      setConfirmModDelUser(false);
    }
  }

  async function handleModDeletePhoto(e, picId) {
    e.stopPropagation();
    setModBusy(`pic-${picId}`);
    try {
      await modDeletePicture(picId);
      onToast(t('admin.modDeleted'));
      load();
    } catch (err) {
      onToast(err.message);
    } finally {
      setModBusy('');
    }
  }

  async function handleModDeleteGb(entryId) {
    if (!data) return;
    setModBusy(`gb-${entryId}`);
    try {
      await modDeleteGuestbookEntry(data.user.uid, entryId);
      onToast(t('admin.modDeleted'));
      load();
    } catch (err) {
      onToast(err.message);
    } finally {
      setModBusy('');
    }
  }

  async function handleModDeleteProp(propId) {
    if (!data) return;
    setModBusy(`prop-${propId}`);
    try {
      await modDeleteProfileProp(data.user.uid, propId);
      onToast(t('admin.modDeleted'));
      load();
    } catch (err) {
      onToast(err.message);
    } finally {
      setModBusy('');
    }
  }

  if (loading && !data) return <div className="ax-card"><div className="ax-card-body">Profil gëtt gelueden...</div></div>;
  if (!data) return null;

  const {
    user,
    friends,
    fans,
    comments,
    reactionCounts = { top: 0, cool: 0, love: 0 },
    myReactions = {},
    guestbook,
    partyPhotos,
    goingEvents,
    friendStatus
  } = data;
  const isMe = currentUser && currentUser.uid === user.uid;
  const onlineUidSet = presence?.onlineUidSet || new Set();
  const liveSession = (presence?.registered || []).find((r) => r.uid === user.uid);
  const vibeEmoji = { top: '🔥', cool: '😎', love: '❤️' };
  const vibeButtons = [
    { key: 'top', emoji: '🔥', label: t('vibe.top'), count: reactionCounts.top || 0 },
    { key: 'cool', emoji: '😎', label: t('vibe.cool'), count: reactionCounts.cool || 0 },
    { key: 'love', emoji: '❤️', label: t('vibe.love'), count: reactionCounts.love || 0 }
  ];

  return (
    <div className="ax-suspect-page">
      <div className="ax-card ax-suspect-hero-card">
        <div className="ax-card-body ax-suspect-hero-body">
          <div className="ax-suspect-hero">
            <button
              type="button"
              className="ax-suspect-avatar-wrap is-clickable"
              onClick={() => setShowAvatarLightbox(true)}
              aria-label={t('common.profilePic')}
              title={t('common.profilePic')}
            >
              <UserAvatar
                uid={user.uid}
                fallback={user.avatarUrl}
                gender={user.gender}
                alt={user.displayName || user.username}
                className="ax-suspect-avatar"
              />
              {liveSession && <span className="ax-suspect-online-dot" aria-hidden="true" />}
            </button>

            <div className="ax-suspect-identity">
              <div className="ax-suspect-name-row">
                <h1 className="ax-suspect-name">
                  <UserName uid={user.uid} fallback={user.displayName || user.username} />
                </h1>
                <span className="mono ax-suspect-age">
                  {user.age}{user.gender === 'f' ? '♀' : user.gender === 'm' ? '♂' : ''}
                </span>
                {user.isSingle && (
                  <span className="ax-tag-pill ax-tag-single">
                    <Heart size={10} fill="#fff" /> {t('common.single')}
                  </span>
                )}
                {liveSession ? (
                  <span className="ax-tag-pill ax-tag-online ax-desktop-only-inline">
                    ● {t('common.online')} ({formatOnlineDuration(liveSession.connectedAt) || '1m'})
                  </span>
                ) : (
                  <span className="ax-tag-pill ax-tag-going ax-desktop-only-inline">
                    {t('profile.lastSeen')} {formatTimestamp(tsToIso(user.lastSeenAt))}
                  </span>
                )}
              </div>

              <div className="ax-suspect-meta-row">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <MapPin size={13} /> {user.homeTown || 'Lëtzebuerg'}
                </span>
                {user.profession && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Briefcase size={13} /> {user.profession}
                  </span>
                )}
              </div>

              {liveSession ? (
                <div className="ax-suspect-mobile-status is-online">
                  ● {t('common.online')} ({formatOnlineDuration(liveSession.connectedAt) || '1m'})
                </div>
              ) : (
                <div className="ax-suspect-mobile-status">
                  {t('profile.lastSeen')} {formatTimestamp(tsToIso(user.lastSeenAt))}
                </div>
              )}

              <div className="ax-suspect-actions ax-desktop-only-flex">
                {!isMe ? (
                  <>
                    <button className="ax-btn ax-btn-crimson ax-btn-sm" onClick={() => onComposeAms(user)}>
                      <Mail size={13} /> {t('profile.sendAms')}
                    </button>
                    <button className="ax-btn ax-btn-outline ax-btn-sm" onClick={handleFriendAction}>
                      {friendStatus === 'friend' ? (
                        <><UserMinus size={13} /> {t('profile.friendsRemove')}</>
                      ) : friendStatus === 'outgoing' ? (
                        <><UserMinus size={13} /> {t('profile.withdrawReq')}</>
                      ) : friendStatus === 'incoming' ? (
                        <><UserPlus size={13} /> {t('profile.acceptFriend')}</>
                      ) : (
                        <><UserPlus size={13} /> {t('profile.addFriend')}</>
                      )}
                    </button>
                  </>
                ) : (
                  <button className="ax-btn ax-btn-dark ax-btn-sm" onClick={onEditProfile}>
                    <Edit3 size={13} /> {t('profile.editProfile')}
                  </button>
                )}
                <ShareButton
                  variant="light"
                  url={`${window.location.origin}/u/${encodeURIComponent(user.uid)}`}
                  title={`${user.username} · alex.lu`}
                  text={`${user.username} · alex.lu:`}
                  onToast={onToast}
                />
              </div>
            </div>

            <div className="ax-profile-views-kpi mono" title="Profile Views (7d / 14d)">
              <TrendingUp size={18} strokeWidth={2} className="ax-profile-views-icon" />
              <div className="ax-profile-views-nums">
                <span className="ax-profile-views-hot">{user.views7d || 0}</span>
                <span className="ax-profile-views-sub">(7d)</span>
                {isMe && viewsDelta > 0 && (
                  <span className="ax-views-delta-badge">
                    {t('views.newDelta').replace('{n}', String(viewsDelta))}
                  </span>
                )}
                <span className="ax-profile-views-sep">·</span>
                <span className="ax-profile-views-14d">{user.views14d || 0} (14d)</span>
              </div>
            </div>
          </div>

          {/* Mobile-only clean full-width action row right below compact avatar+identity */}
          <div className="ax-suspect-actions ax-mobile-only-actions">
            {!isMe ? (
              <>
                <button className="ax-btn ax-btn-crimson ax-btn-sm" style={{ flex: 1 }} onClick={() => onComposeAms(user)}>
                  <Mail size={14} /> {t('profile.sendAms')}
                </button>
                <button className="ax-btn ax-btn-outline ax-btn-sm" style={{ flex: 1 }} onClick={handleFriendAction}>
                  {friendStatus === 'friend' ? (
                    <><UserMinus size={14} /> {t('profile.friendsRemove')}</>
                  ) : friendStatus === 'outgoing' ? (
                    <><UserMinus size={14} /> {t('profile.withdrawReq')}</>
                  ) : friendStatus === 'incoming' ? (
                    <><UserPlus size={14} /> {t('profile.acceptFriend')}</>
                  ) : (
                    <><UserPlus size={14} /> {t('profile.addFriend')}</>
                  )}
                </button>
              </>
            ) : (
              <button className="ax-btn ax-btn-dark ax-btn-sm" style={{ flex: 1 }} onClick={onEditProfile}>
                <Edit3 size={14} /> {t('profile.editProfile')}
              </button>
            )}
            <ShareButton
              variant="light"
              url={`${window.location.origin}/u/${encodeURIComponent(user.uid)}`}
              title={`${user.username} · alex.lu`}
              text={`${user.username} · alex.lu:`}
              onToast={onToast}
            />
          </div>

          {staffRole?.isModerator && !isMe && (
            <div className="ax-mod-bar">
              <span className="mono" style={{ fontSize: 10.5, fontWeight: 700, color: '#f59e0b', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Shield size={12} /> {t('admin.modBar')}
              </span>
              <button
                type="button"
                className="ax-btn ax-btn-ghost-dark ax-btn-sm"
                disabled={modBusy === 'avatar'}
                onClick={handleModClearAvatar}
              >
                <ImageOff size={12} /> {t('admin.clearAvatar')}
              </button>
              {!confirmModDelUser ? (
                <button
                  type="button"
                  className="ax-btn ax-btn-sm"
                  style={{ background: '#7f1d1d', color: '#fff', borderColor: '#ef4444' }}
                  onClick={() => setConfirmModDelUser(true)}
                >
                  <Trash2 size={12} /> {t('admin.deleteAccount')}
                </button>
              ) : (
                <button
                  type="button"
                  className="ax-btn ax-btn-crimson ax-btn-sm"
                  disabled={modBusy === 'user'}
                  onClick={handleModDeleteUser}
                >
                  <Trash2 size={12} /> {t('admin.confirmDeleteAccount')}
                </button>
              )}
            </div>
          )}
        </div>

        <div className="ax-suspect-subbar">
          <div className="ax-vibe-btn-group ax-suspect-vibes">
            {vibeButtons.map((vb) => {
              const active = Boolean(myReactions[vb.key]);
              return (
                <button
                  key={vb.key}
                  type="button"
                  className={`ax-vibe-btn ${active ? 'active' : ''}`}
                  disabled={reactingVibe === vb.key}
                  onClick={() => handleReactProfile(vb.key)}
                  title={isMe ? `${vb.label} Reaktiounen op dengem Profil` : `${user.username} ${vb.label} ginn`}
                >
                  <span>{vb.emoji}</span>
                  <span>{vb.label}</span>
                  <span className="ax-vibe-count mono">{vb.count}</span>
                </button>
              );
            })}
          </div>

          <div className="ax-pill-group ax-suspect-tabs">
            <button className={`ax-pill-tab ${tab === 'infos' ? 'active' : ''}`} onClick={() => setTab('infos')}>
              {t('profile.tabInfos')}
            </button>
            <button className={`ax-pill-tab ${tab === 'gallery' ? 'active' : ''}`} onClick={() => setTab('gallery')}>
              {t('profile.tabPhotos')}
              <span className={`ax-count-badge ${partyPhotos.length === 0 ? 'is-zero' : ''}`}>{partyPhotos.length}</span>
            </button>
            <button className={`ax-pill-tab ${tab === 'guestbook' ? 'active' : ''}`} onClick={() => setTab('guestbook')}>
              {t('profile.tabGuestbook')}
              <span className={`ax-count-badge ${guestbook.length === 0 ? 'is-zero' : ''}`}>{guestbook.length}</span>
            </button>
            <button className={`ax-pill-tab ${tab === 'props' ? 'active' : ''}`} onClick={() => setTab('props')}>
              {t('profile.tabProps')}
              <span className={`ax-count-badge ${comments.length === 0 ? 'is-zero' : ''}`}>{comments.length}</span>
            </button>
            <button className={`ax-pill-tab ${tab === 'fans' ? 'active' : ''}`} onClick={() => setTab('fans')}>
              {t('profile.tabFans')}
              <span className={`ax-count-badge ${fans.length === 0 ? 'is-zero' : ''}`}>{fans.length}</span>
            </button>
          </div>
        </div>
      </div>

      {tab === 'infos' && (() => {
        const hasRightCol = goingEvents.length > 0 || partyPhotos.length > 0;
        return (
          <div className={`ax-bento-main ${hasRightCol ? '' : 'ax-bento-full'}`}>
            <div>
              <div className="ax-card ax-suspect-bio-card">
                <div className="ax-card-head ax-suspect-bio-head">
                  <div>
                    <span className="ax-section-eyebrow">
                      {t('profile.about')} <UserName uid={user.uid} fallback={user.displayName || user.username} />
                    </span>
                    <h3 className="ax-card-title">{t('profile.bioTitle')}</h3>
                  </div>
                </div>
                <div className="ax-card-body">
                  <p style={{ margin: 0 }}>{user.bio || t('profile.noBio')}</p>
                </div>
              </div>

              {user.isSingle && (
                <div className="ax-card" style={{ borderColor: 'rgba(224,30,36,0.35)', background: 'var(--crimson-soft)' }}>
                  <div className="ax-card-head" style={{ borderBottomColor: 'rgba(224,30,36,0.18)' }}>
                    <h3 className="ax-card-title" style={{ color: 'var(--crimson)' }}>
                      <Heart size={15} fill="currentColor" /> {t('profile.singleProfile')}
                    </h3>
                  </div>
                  <div className="ax-card-body">
                    <div>
                      <strong><UserName uid={user.uid} fallback={user.displayName || user.username} /></strong> {t('profile.isSingleText')}
                      {user.partnerPref?.ageRange ? ` (${user.partnerPref.ageRange})` : ''}
                      {user.partnerPref?.intention ? ` — ${user.partnerPref.intention}` : ''}.
                    </div>
                    {user.partnerPref?.looklike && (
                      <p style={{ margin: '6px 0 0', fontStyle: 'italic', color: 'var(--ink-secondary)' }}>
                        “{user.partnerPref.looklike}”
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {hasRightCol && (
              <div>
                {goingEvents.length > 0 && (
                  <div className="ax-card">
                    <div className="ax-card-head">
                      <div>
                        <span className="ax-section-eyebrow">Agenda</span>
                        <h3 className="ax-card-title">{t('profile.goingOut')}</h3>
                      </div>
                    </div>
                    <div className="ax-card-body" style={{ padding: '6px 12px' }}>
                      {goingEvents.map((ev) => (
                        <div
                          key={ev.id}
                          onClick={onOpenAgenda}
                          style={{ padding: '8px 0', borderBottom: '1px solid var(--border)', cursor: 'pointer' }}
                        >
                          <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                            <Calendar size={12} color="var(--crimson)" /> {ev.title}
                          </div>
                          <div className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                            {formatCoolDate(ev.dateKey || tsToIso(ev.startAt))} · {ev.where}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {partyPhotos.length > 0 && (
                  <div className="ax-card">
                    <div className="ax-card-head">
                      <h3 className="ax-card-title">
                        {t('profile.partyPhotos')}
                        <span className="ax-count-badge">{partyPhotos.length}</span>
                      </h3>
                      <button className="ax-btn ax-btn-outline ax-btn-sm" onClick={() => setTab('gallery')}>{t('common.all')}</button>
                    </div>
                    <div className="ax-card-body">
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        {partyPhotos.slice(0, 4).map((p) => (
                          <div key={p.id} className="ax-photo-tile" onClick={() => onOpenPicture(p.id)}>
                            <div className="ax-photo-tile-img">
                              <img src={p.thumbUrl || p.imgUrl} alt={p.eventName} />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {friends.length > 0 && (
              <div className="ax-card" style={{ gridColumn: '1 / -1' }}>
                <div className="ax-card-head">
                  <h3 className="ax-card-title">
                    {t('profile.friends')}
                    <span className="ax-count-badge">{friends.length}</span>
                  </h3>
                </div>
                <div className="ax-card-body">
                  <div className="ax-user-grid ax-suspect-friends-grid">
                    {friends.map((f) => <UserCard key={f.uid} user={f} onlineUidSet={onlineUidSet} onOpenUser={onOpenUser} showGoing={false} />)}
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {tab === 'gallery' && (
        <div className="ax-card">
          <div className="ax-card-head"><h3 className="ax-card-title">{t('profile.uploadedTagged')}</h3></div>
          <div className="ax-card-body">
            {partyPhotos.length === 0 ? (
              <div style={{ color: 'var(--ink-muted)' }}>{t('profile.noPartyPhotos')}</div>
            ) : (
              <div className="ax-photo-grid">
                {partyPhotos.map((p) => (
                  <div key={p.id} className="ax-photo-tile" onClick={() => onOpenPicture(p.id)}>
                    <div className="ax-photo-tile-img">
                      <img src={p.thumbUrl || p.imgUrl} alt={p.eventName} />
                      <span className="mono" style={{ position: 'absolute', top: 8, left: 8, background: 'rgba(17,17,20,0.84)', color: '#fff', fontSize: 10, padding: '2px 7px', borderRadius: 99 }}>
                        {p.badge}
                      </span>
                      {staffRole?.isModerator && (
                        <button
                          type="button"
                          className="ax-mod-tile-del"
                          disabled={modBusy === `pic-${p.id}`}
                          onClick={(e) => handleModDeletePhoto(e, p.id)}
                          title={t('admin.deletePhotoPerm')}
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                    <div style={{ padding: '8px 10px', fontWeight: 600, fontSize: 12.5 }}>{p.eventName}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'guestbook' && (
        <div className="ax-card">
          <div className="ax-card-head">
            <h3 className="ax-card-title">
              {t('profile.tabGuestbook')}
              <span className={`ax-count-badge ${guestbook.length === 0 ? 'is-zero' : ''}`}>{guestbook.length}</span>
            </h3>
          </div>
          <div className="ax-card-body">
            {currentUser && (
              <form onSubmit={submitGuestbook} style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
                <input
                  className="ax-input"
                  value={gbText}
                  onChange={(e) => setGbText(e.target.value)}
                  placeholder={t('profile.gbPlaceholder', { name: user.displayName || user.username })}
                />
                <button className="ax-btn ax-btn-crimson"><Send size={13} /> {t('common.post')}</button>
              </form>
            )}
            {guestbook.length === 0 ? (
              <div style={{ color: 'var(--ink-muted)' }}>{t('profile.noGb')}</div>
            ) : (
              guestbook.map((g) => {
                const hypeUids = Array.isArray(g.hypeUids) ? g.hypeUids : [];
                const isHyped = Boolean(currentUser?.uid && hypeUids.includes(currentUser.uid));
                return (
                  <div key={g.id} className="ax-shout-row">
                    <UserAvatar uid={g.authorUid} fallback={g.authorAvatar} alt={g.authorName} onClick={() => onOpenUser(g.authorUid)} style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover', cursor: 'pointer' }} />
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <a onClick={() => onOpenUser(g.authorUid)}>
                          <UserName uid={g.authorUid} fallback={g.authorName} />
                        </a>
                        <span className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)', marginLeft: 'auto' }}>{formatTimestamp(tsToIso(g.createdAt))}</span>
                        {staffRole?.isModerator && (
                          <button
                            type="button"
                            className="ax-mod-inline-btn"
                            disabled={modBusy === `gb-${g.id}`}
                            onClick={() => handleModDeleteGb(g.id)}
                            title="Mod: Delete entry"
                          >
                            <Trash2 size={10} />
                          </button>
                        )}
                      </div>
                      <div className="ax-shout-msg-row">
                        <div className="ax-shout-msg-text">{g.comment}</div>
                        <button
                          type="button"
                          className={`ax-hype-btn ${isHyped ? 'active' : ''}`}
                          onClick={async () => {
                            if (!currentUser) return onToast(t('photo.loginToComment'));
                            const nextUids = isHyped
                              ? hypeUids.filter((u) => u !== currentUser.uid)
                              : [...hypeUids, currentUser.uid];
                            setData((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    guestbook: prev.guestbook.map((item) =>
                                      item.id === g.id ? { ...item, hypeUids: nextUids } : item
                                    )
                                  }
                                : prev
                            );
                            try {
                              await toggleCommentHype(['users', user.uid, 'guestbook', g.id], isHyped, currentUser);
                            } catch (err) {
                              onToast(err.message);
                              load();
                            }
                          }}
                          title="Hype"
                        >
                          <span>🔥</span>
                          <span>{hypeUids.length > 0 ? hypeUids.length : 'Hype'}</span>
                        </button>
                      </div>
                      {g.answer ? (
                        <div style={{ marginTop: 6, padding: '7px 10px', background: 'var(--bg-paper)', borderLeft: '3px solid var(--crimson)', borderRadius: 6, fontSize: 12.5 }}>
                          <strong><UserName uid={user.uid} fallback={user.displayName || user.username} />:</strong> {g.answer}
                        </div>
                      ) : isMe ? (
                        <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                          <input
                            className="ax-input"
                            value={replyDrafts[g.id] || ''}
                            onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [g.id]: e.target.value }))}
                            placeholder={t('profile.replyPlaceholder')}
                          />
                          <button className="ax-btn ax-btn-dark ax-btn-sm" onClick={() => submitReply(g)}>{t('profile.reply')}</button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {tab === 'props' && (
        <div className="ax-card">
          <div className="ax-card-head">
            <h3 className="ax-card-title">
              {t('profile.propsTitle')}
              <span className={`ax-count-badge ${comments.length === 0 ? 'is-zero' : ''}`}>{comments.length}</span>
            </h3>
          </div>
          <div className="ax-card-body">
            {currentUser && !isMe && (
              <form onSubmit={submitComment} style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
                <input className="ax-input" value={commentText} onChange={(e) => setCommentText(e.target.value)} placeholder={t('profile.propsPlaceholder', { name: user.displayName || user.username })} />
                <button className="ax-btn ax-btn-crimson"><Send size={13} /> {t('common.send')}</button>
              </form>
            )}
            {comments.length === 0 ? (
              <div style={{ color: 'var(--ink-muted)' }}>{t('profile.noProps')}</div>
            ) : (
              comments.map((c) => {
                const hypeUids = Array.isArray(c.hypeUids) ? c.hypeUids : [];
                const isHyped = Boolean(currentUser?.uid && hypeUids.includes(currentUser.uid));
                return (
                  <div key={c.id} className="ax-shout-row">
                    <UserAvatar uid={c.authorUid} fallback={c.authorAvatar} alt={c.authorName} onClick={() => onOpenUser(c.authorUid)} style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover', cursor: 'pointer' }} />
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <a onClick={() => onOpenUser(c.authorUid)}>
                          <UserName uid={c.authorUid} fallback={c.authorName} />
                        </a>
                        <span className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)', marginLeft: 'auto' }}>{formatTimestamp(tsToIso(c.createdAt))}</span>
                        {staffRole?.isModerator && (
                          <button
                            type="button"
                            className="ax-mod-inline-btn"
                            disabled={modBusy === `prop-${c.id}`}
                            onClick={() => handleModDeleteProp(c.id)}
                            title="Mod: Delete prop"
                          >
                            <Trash2 size={10} />
                          </button>
                        )}
                      </div>
                      <div className="ax-shout-msg-row">
                        <div className="ax-shout-msg-text">{c.comment}</div>
                        <button
                          type="button"
                          className={`ax-hype-btn ${isHyped ? 'active' : ''}`}
                          onClick={async () => {
                            if (!currentUser) return onToast(t('photo.loginToComment'));
                            const nextUids = isHyped
                              ? hypeUids.filter((u) => u !== currentUser.uid)
                              : [...hypeUids, currentUser.uid];
                            setData((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    comments: prev.comments.map((item) =>
                                      item.id === c.id ? { ...item, hypeUids: nextUids } : item
                                    )
                                  }
                                : prev
                            );
                            try {
                              await toggleCommentHype(['users', user.uid, 'props', c.id], isHyped, currentUser);
                            } catch (err) {
                              onToast(err.message);
                              load();
                            }
                          }}
                          title="Hype"
                        >
                          <span>🔥</span>
                          <span>{hypeUids.length > 0 ? hypeUids.length : 'Hype'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {tab === 'fans' && (
        <div className="ax-card">
          <div className="ax-card-head">
            <h3 className="ax-card-title">
              {t('profile.fansTitle')}
              <span className={`ax-count-badge ${fans.length === 0 ? 'is-zero' : ''}`}>{fans.length}</span>
            </h3>
          </div>
          <div className="ax-card-body">
            {fans.length === 0 ? (
              <div style={{ color: 'var(--ink-muted)' }}>{t('profile.noFans')}</div>
            ) : (
              <div className="ax-user-grid">
                {fans.map((f) => (
                  <div key={f.uid} style={{ position: 'relative' }}>
                    <UserCard user={f} onlineUidSet={onlineUidSet} onOpenUser={onOpenUser} showGoing={false} />
                    {f.reactions?.length > 0 && (
                      <div className="ax-fan-reaction-badge" title="Huet op dëse Profil reagéiert">
                        {f.reactions.map((r) => vibeEmoji[r]).filter(Boolean).join(' ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {mutualUser && (
        <MutualVibeModal
          currentUser={currentUser}
          otherUser={mutualUser}
          onSendAms={onComposeAms}
          onClose={() => setMutualUser(null)}
        />
      )}

      {showAvatarLightbox &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="ax-avatar-lightbox-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={t('common.profilePic')}
            onClick={() => setShowAvatarLightbox(false)}
          >
            <button
              type="button"
              className="ax-avatar-lightbox-close"
              aria-label={t('common.close')}
              onClick={() => setShowAvatarLightbox(false)}
            >
              <X size={20} />
            </button>
            <div
              className="ax-avatar-lightbox-card"
              onClick={(e) => e.stopPropagation()}
            >
              <UserAvatar
                uid={user.uid}
                fallback={user.avatarUrl}
                gender={user.gender}
                alt={user.displayName || user.username}
                className="ax-avatar-lightbox-img"
              />
              <div className="ax-avatar-lightbox-meta">
                <strong>
                  <UserName uid={user.uid} fallback={user.displayName || user.username} />
                </strong>
                <span className="mono">
                  {user.age}{user.gender === 'f' ? '♀' : user.gender === 'm' ? '♂' : ''}
                  {user.homeTown ? ` · ${user.homeTown}` : ''}
                </span>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
