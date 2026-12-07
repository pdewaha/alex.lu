import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Camera, Check, CheckCheck, MessageCircle, Plus, Search, Send, Trash2, X } from 'lucide-react';
import {
  subscribeAmsThreads,
  markAmsThreadRead,
  deleteAmsThread,
  sendAmsMessage,
  fetchAllUsersBrief,
  tsToIso
} from '../firebase/service.js';
import { formatTimestamp } from '../api.js';
import { UserAvatar, UserName } from './UserAvatar.jsx';
import { useI18n } from '../i18n.jsx';

function formatBubbleTime(createdMs, createdAt) {
  const iso = tsToIso(createdAt);
  const d = iso ? new Date(iso) : new Date(createdMs || Date.now());
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function getDaySeparatorKey(createdMs, createdAt) {
  const iso = tsToIso(createdAt);
  const d = iso ? new Date(iso) : new Date(createdMs || Date.now());
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatDaySeparatorLabel(dayKey, lang) {
  if (!dayKey) return '';
  const now = new Date();
  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  const yestKey = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;

  if (dayKey === todayKey) {
    return lang === 'fr' ? "Aujourd'hui" : lang === 'de' ? 'Heute' : lang === 'en' ? 'Today' : 'Haut';
  }
  if (dayKey === yestKey) {
    return lang === 'fr' ? 'Hier' : lang === 'de' ? 'Gestern' : lang === 'en' ? 'Yesterday' : 'Gëschter';
  }
  const [yr, mo, da] = dayKey.split('-');
  return `${da}.${mo}.${yr}`;
}

export function AmsThreadView({
  currentUser,
  onlineUidSet,
  initialPeerUid = '',
  onOpenUser,
  onOpenPicture,
  onRefreshMeta,
  onToast
}) {
  const { t, lang } = useI18n();
  const [threads, setThreads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activePeerUid, setActivePeerUid] = useState(initialPeerUid || '');
  const [draftPeer, setDraftPeer] = useState(null); // { uid, username, displayName, avatarUrl, gender } when starting a brand new chat
  const [searchQuery, setSearchQuery] = useState('');
  const [composerText, setComposerText] = useState('');
  const [sending, setSending] = useState(false);
  const [showNewChatPicker, setShowNewChatPicker] = useState(false);
  const [allUsers, setAllUsers] = useState([]);
  const [userPickerQuery, setUserPickerQuery] = useState('');
  const [confirmDeletePeer, setConfirmDeletePeer] = useState('');
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (initialPeerUid) {
      setActivePeerUid(initialPeerUid);
    }
  }, [initialPeerUid]);

  useEffect(() => {
    if (!currentUser?.uid) {
      setThreads([]);
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    const unsub = subscribeAmsThreads(currentUser.uid, (nextThreads) => {
      setThreads(nextThreads);
      setLoading(false);
    });
    return unsub;
  }, [currentUser?.uid]);

  // On desktop, auto-select the newest thread when none is active yet
  useEffect(() => {
    if (loading || activePeerUid || draftPeer) return;
    if (threads.length > 0 && typeof window !== 'undefined' && window.innerWidth >= 760) {
      setActivePeerUid(threads[0].peerUid);
    }
  }, [loading, threads, activePeerUid, draftPeer]);

  // Clear draftPeer once real thread appears in snapshot
  useEffect(() => {
    if (draftPeer && threads.some((th) => th.peerUid === draftPeer.uid)) {
      setDraftPeer(null);
    }
  }, [draftPeer, threads]);

  const activeThread = useMemo(() => {
    if (!activePeerUid) return null;
    const found = threads.find((th) => th.peerUid === activePeerUid);
    if (found) return found;
    if (draftPeer && draftPeer.uid === activePeerUid) {
      return {
        peerUid: draftPeer.uid,
        peerName: draftPeer.displayName || draftPeer.username || 'Member',
        peerAvatar: draftPeer.avatarUrl || '',
        peerGender: draftPeer.gender,
        messages: [],
        unreadCount: 0,
        lastMessage: null,
        lastAt: Date.now()
      };
    }
    return null;
  }, [threads, activePeerUid, draftPeer]);

  // Auto-mark unread incoming messages in the open thread as read
  useEffect(() => {
    if (!activeThread || !currentUser?.uid || activeThread.unreadCount === 0) return;
    markAmsThreadRead(activeThread.messages, currentUser.uid)
      .then((marked) => {
        if (marked > 0) onRefreshMeta?.();
      })
      .catch(() => {});
  }, [activeThread?.peerUid, activeThread?.unreadCount, currentUser?.uid]);

  // Smooth scroll to latest bubble when switching threads or receiving/sending messages
  useEffect(() => {
    if (!activeThread) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
  }, [activeThread?.peerUid, activeThread?.messages?.length]);

  useEffect(() => {
    setConfirmDeletePeer('');
  }, [activePeerUid]);

  async function openNewChatPicker() {
    setShowNewChatPicker(true);
    setUserPickerQuery('');
    if (allUsers.length === 0) {
      try {
        const list = await fetchAllUsersBrief();
        setAllUsers(list);
      } catch {
        // ignore
      }
    }
  }

  function startChatWithUser(u) {
    setShowNewChatPicker(false);
    const existing = threads.find((th) => th.peerUid === u.uid);
    if (existing) {
      setDraftPeer(null);
      setActivePeerUid(existing.peerUid);
    } else {
      setDraftPeer(u);
      setActivePeerUid(u.uid);
    }
    setTimeout(() => inputRef.current?.focus(), 60);
  }

  async function handleSend(e) {
    e?.preventDefault();
    if (!activeThread || !currentUser) return;
    const text = composerText.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      await sendAmsMessage({
        recipient: {
          uid: activeThread.peerUid,
          username: activeThread.peerName,
          displayName: activeThread.peerName,
          avatarUrl: activeThread.peerAvatar,
          gender: activeThread.peerGender
        },
        message: text,
        currentUser
      });
      setComposerText('');
      onRefreshMeta?.();
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
        inputRef.current?.focus();
      }, 40);
    } catch (err) {
      onToast?.(err.message);
    } finally {
      setSending(false);
    }
  }

  async function handleDeleteActiveThread() {
    if (!activeThread || !currentUser?.uid) return;
    if (confirmDeletePeer !== activeThread.peerUid) {
      setConfirmDeletePeer(activeThread.peerUid);
      return;
    }
    try {
      await deleteAmsThread(activeThread.messages, currentUser.uid);
      setConfirmDeletePeer('');
      setDraftPeer(null);
      setActivePeerUid('');
      onRefreshMeta?.();
      onToast?.('✓');
    } catch (err) {
      onToast?.(err.message);
    }
  }

  if (!currentUser) {
    return (
      <div className="ax-card">
        <div className="ax-card-body">{t('ams.loginNeeded')}</div>
      </div>
    );
  }

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (th) =>
        String(th.peerName || '').toLowerCase().includes(q) ||
        String(th.lastMessage?.message || '').toLowerCase().includes(q)
    );
  }, [threads, searchQuery]);

  const filteredPickerUsers = useMemo(() => {
    const q = userPickerQuery.trim().toLowerCase();
    return allUsers
      .filter((u) => u.uid !== currentUser.uid)
      .filter((u) => {
        if (!q) return true;
        return (
          String(u.displayName || '').toLowerCase().includes(q) ||
          String(u.username || '').toLowerCase().includes(q) ||
          String(u.homeTown || '').toLowerCase().includes(q)
        );
      });
  }, [allUsers, currentUser.uid, userPickerQuery]);

  const youPrefix = lang === 'fr' ? 'Toi: ' : lang === 'de' ? 'Du: ' : lang === 'en' ? 'You: ' : 'Du: ';
  const selectHint =
    lang === 'fr'
      ? 'Choisis une conversation ou commence un nouveau chat.'
      : lang === 'de'
        ? 'Wähle einen Chat oder starte eine neue Nachricht.'
        : lang === 'en'
          ? 'Pick a conversation or start a new chat.'
          : 'Wiel eng Konversatioun aus oder start en neie Chat.';
  const startChatHint =
    lang === 'fr'
      ? 'Dis bonjour pour démarrer la conversation.'
      : lang === 'de'
        ? 'Schreib einfach Hallo, um den Chat zu starten.'
        : lang === 'en'
          ? 'Say hi to start the conversation.'
          : 'Schreif Moien fir de Chat ze starten.';

  return (
    <div className="ax-card ax-ams-card">
      <div className={`ax-ams-shell ${activeThread ? 'has-active' : ''}`}>
        {/* LEFT PANE: INBOX THREAD LIST */}
        <aside className="ax-ams-sidebar">
          <div className="ax-ams-sidebar-head">
            <div>
              <span className="ax-section-eyebrow">Alex Messaging System</span>
              <h2 className="ax-card-title">{t('ams.title')}</h2>
            </div>
            <button
              type="button"
              className="ax-btn ax-btn-crimson ax-btn-sm"
              onClick={openNewChatPicker}
            >
              <Plus size={14} /> {t('ams.new')}
            </button>
          </div>

          {threads.length > 3 && (
            <div className="ax-ams-search-wrap">
              <Search size={13} className="ax-ams-search-icon" />
              <input
                type="text"
                className="ax-input ax-ams-search-input"
                placeholder={lang === 'fr' ? 'Rechercher…' : lang === 'de' ? 'Suchen…' : lang === 'en' ? 'Search chats…' : 'Sichen…'}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          )}

          <div className="ax-ams-thread-list">
            {loading ? (
              <div className="ax-ams-empty">{t('common.loading')}</div>
            ) : filteredThreads.length === 0 ? (
              <div className="ax-ams-empty">
                <MessageCircle size={26} style={{ opacity: 0.35, marginBottom: 6 }} />
                <div>{t('ams.empty')}</div>
                <button
                  type="button"
                  className="ax-btn ax-btn-crimson ax-btn-sm"
                  style={{ marginTop: 10 }}
                  onClick={openNewChatPicker}
                >
                  <Plus size={13} /> {t('ams.new')}
                </button>
              </div>
            ) : (
              filteredThreads.map((th) => {
                const isActive = activeThread?.peerUid === th.peerUid;
                const isOnline = onlineUidSet?.has(th.peerUid);
                const last = th.lastMessage;
                const previewText = last
                  ? `${last.isMine ? youPrefix : ''}${last.message || (last.attachment?.type === 'picture' ? '📷 Foto' : '')}`
                  : '';
                return (
                  <button
                    key={th.peerUid}
                    type="button"
                    className={`ax-ams-thread-item ${isActive ? 'is-active' : ''} ${th.unreadCount > 0 ? 'has-unread' : ''}`}
                    onClick={() => {
                      setDraftPeer(null);
                      setActivePeerUid(th.peerUid);
                    }}
                  >
                    <div className="ax-ams-avatar-wrap">
                      <UserAvatar
                        uid={th.peerUid}
                        fallback={th.peerAvatar}
                        alt={th.peerName}
                        className="ax-ams-avatar"
                      />
                      {isOnline && <span className="ax-ams-online-dot" aria-hidden="true" />}
                    </div>
                    <div className="ax-ams-thread-meta">
                      <div className="ax-ams-thread-top">
                        <span className="ax-ams-thread-name">
                          <UserName uid={th.peerUid} fallback={th.peerName} />
                        </span>
                        <span className="mono ax-ams-thread-time">
                          {last ? formatTimestamp(tsToIso(last.createdAt)) : ''}
                        </span>
                      </div>
                      <div className="ax-ams-thread-bottom">
                        <span className="ax-ams-thread-preview">{previewText}</span>
                        {th.unreadCount > 0 && (
                          <span className="ax-ams-unread-pill mono">
                            {th.unreadCount > 99 ? '99+' : th.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* RIGHT PANE: ACTIVE WHATSAPP-STYLE THREAD */}
        <section className="ax-ams-chat">
          {!activeThread ? (
            <div className="ax-ams-chat-empty">
              <MessageCircle size={36} style={{ opacity: 0.25 }} />
              <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--ink)' }}>{t('ams.title')}</div>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--ink-muted)', maxWidth: 280 }}>{selectHint}</p>
              <button type="button" className="ax-btn ax-btn-crimson ax-btn-sm" onClick={openNewChatPicker}>
                <Plus size={13} /> {t('ams.new')}
              </button>
            </div>
          ) : (
            <>
              <header className="ax-ams-chat-head">
                <button
                  type="button"
                  className="ax-ams-back-btn"
                  aria-label={t('common.back')}
                  onClick={() => {
                    setActivePeerUid('');
                    setDraftPeer(null);
                  }}
                >
                  <ArrowLeft size={18} />
                </button>

                <button
                  type="button"
                  className="ax-ams-chat-peer"
                  onClick={() => onOpenUser(activeThread.peerUid)}
                >
                  <div className="ax-ams-avatar-wrap">
                    <UserAvatar
                      uid={activeThread.peerUid}
                      fallback={activeThread.peerAvatar}
                      gender={activeThread.peerGender}
                      alt={activeThread.peerName}
                      className="ax-ams-avatar is-sm"
                    />
                    {onlineUidSet?.has(activeThread.peerUid) && (
                      <span className="ax-ams-online-dot" aria-hidden="true" />
                    )}
                  </div>
                  <div className="ax-ams-chat-peer-copy">
                    <strong>
                      <UserName uid={activeThread.peerUid} fallback={activeThread.peerName} />
                    </strong>
                    <span className="mono">
                      {onlineUidSet?.has(activeThread.peerUid) ? `● ${t('common.online')}` : 'alex.lu'}
                    </span>
                  </div>
                </button>

                {activeThread.messages.length > 0 && (
                  <button
                    type="button"
                    className={`ax-btn ax-btn-sm ${confirmDeletePeer === activeThread.peerUid ? 'ax-btn-crimson' : 'ax-btn-outline'}`}
                    title="Delete chat"
                    onClick={handleDeleteActiveThread}
                    style={{ marginLeft: 'auto', flexShrink: 0 }}
                  >
                    <Trash2 size={13} />
                    {confirmDeletePeer === activeThread.peerUid && (
                      <span style={{ fontSize: 11 }}>{lang === 'en' ? 'Confirm' : 'Sécher?'}</span>
                    )}
                  </button>
                )}
              </header>

              <div className="ax-ams-messages">
                {activeThread.messages.length === 0 ? (
                  <div className="ax-ams-empty" style={{ margin: 'auto' }}>
                    {startChatHint}
                  </div>
                ) : (
                  activeThread.messages.map((m, idx) => {
                    const dayKey = getDaySeparatorKey(m.createdMs, m.createdAt);
                    const prevDayKey =
                      idx > 0 ? getDaySeparatorKey(activeThread.messages[idx - 1].createdMs, activeThread.messages[idx - 1].createdAt) : '';
                    const showDay = dayKey && dayKey !== prevDayKey;
                    return (
                      <React.Fragment key={m.id}>
                        {showDay && (
                          <div className="ax-ams-day-sep">
                            <span className="mono">{formatDaySeparatorLabel(dayKey, lang)}</span>
                          </div>
                        )}
                        <div className={`ax-ams-bubble-row ${m.isMine ? 'is-mine' : 'is-theirs'}`}>
                          <div className={`ax-ams-bubble ${m.isMine ? 'is-mine' : 'is-theirs'}`}>
                            <div className="ax-ams-bubble-text">{m.message}</div>
                            {m.attachment?.type === 'picture' && m.attachment?.id && (
                              <button
                                type="button"
                                className="ax-ams-bubble-attach"
                                onClick={() => onOpenPicture(m.attachment.id)}
                              >
                                <Camera size={13} /> {t('ams.viewPhoto')}
                              </button>
                            )}
                            <div className="ax-ams-bubble-meta mono">
                              <span>{formatBubbleTime(m.createdMs, m.createdAt)}</span>
                              {m.isMine && (
                                <span className="ax-ams-ticks" aria-label={m.read ? 'Read' : 'Sent'}>
                                  {m.read ? <CheckCheck size={13} /> : <Check size={13} />}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </React.Fragment>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              <form className="ax-ams-composer" onSubmit={handleSend}>
                <textarea
                  ref={inputRef}
                  rows={1}
                  className="ax-ams-input"
                  placeholder={t('ams.msgPlaceholder')}
                  value={composerText}
                  onChange={(e) => setComposerText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                />
                <button
                  type="submit"
                  className="ax-ams-send-btn"
                  disabled={sending || !composerText.trim()}
                  aria-label={t('common.send')}
                >
                  <Send size={16} />
                </button>
              </form>
            </>
          )}
        </section>
      </div>

      {/* NEW CHAT MEMBER PICKER MODAL */}
      {showNewChatPicker && (
        <div className="ax-modal-backdrop ax-compose-backdrop" onClick={() => setShowNewChatPicker(false)}>
          <div className="ax-modal" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <div className="ax-modal-head">
              <strong>{t('ams.composeTitle')}</strong>
              <button type="button" className="ax-btn ax-btn-ghost-dark ax-btn-sm" onClick={() => setShowNewChatPicker(false)}>
                <X size={14} />
              </button>
            </div>
            <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ position: 'relative' }}>
                <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--ink-muted)' }} />
                <input
                  type="text"
                  className="ax-input"
                  style={{ paddingLeft: 32 }}
                  autoFocus
                  placeholder={t('ams.chooseRecipient')}
                  value={userPickerQuery}
                  onChange={(e) => setUserPickerQuery(e.target.value)}
                />
              </div>
              <div className="ax-ams-picker-list">
                {filteredPickerUsers.length === 0 ? (
                  <div style={{ padding: 18, textAlign: 'center', fontSize: 12.5, color: 'var(--ink-muted)' }}>
                    {allUsers.length === 0 ? t('common.loading') : '—'}
                  </div>
                ) : (
                  filteredPickerUsers.map((u) => (
                    <button
                      key={u.uid}
                      type="button"
                      className="ax-ams-picker-row"
                      onClick={() => startChatWithUser(u)}
                    >
                      <UserAvatar
                        uid={u.uid}
                        fallback={u.avatarUrl}
                        gender={u.gender}
                        alt={u.displayName || u.username}
                        className="ax-ams-avatar is-sm"
                      />
                      <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                        <div style={{ fontWeight: 700, fontSize: 13.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          <UserName uid={u.uid} fallback={u.displayName || u.username} />
                        </div>
                        <div className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                          {u.age ? `${u.age}${u.gender === 'f' ? '♀' : u.gender === 'm' ? '♂' : ''} · ` : ''}
                          {u.homeTown || 'Lëtzebuerg'}
                        </div>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
