import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  Shield,
  Users,
  Camera,
  Calendar,
  MessageSquare,
  Flame,
  Flag,
  RefreshCw,
  RotateCcw,
  Trash2,
  UserPlus,
  Search,
  ImageOff,
  CheckCircle2,
  ListChecks,
  Clock,
  Mail,
  X
} from 'lucide-react';
import { formatTimestamp } from '../api.js';
import {
  fetchAdminDashboard,
  modRestorePicture,
  modDeletePicture,
  modClearUserAvatar,
  modDeleteUser,
  adminSetStaffRole,
  adminWhitelistWaitlistUser,
  adminWhitelistAllPending,
  adminRevokeWhitelistUser,
  adminSyncAgenda
} from '../firebase/service.js';
import { UserAvatar } from './UserAvatar.jsx';
import { useI18n } from '../i18n.jsx';

/* ---- FUZZY + PARTIAL STRING MATCHING ENGINE (Email / Name / Handle) ---- */
function normText(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function levenshteinBounded(a, b, maxDist) {
  const al = a.length;
  const bl = b.length;
  if (Math.abs(al - bl) > maxDist) return maxDist + 1;
  if (al === 0) return bl;
  if (bl === 0) return al;
  let prev = new Array(bl + 1);
  let curr = new Array(bl + 1);
  for (let j = 0; j <= bl; j++) prev[j] = j;
  for (let i = 1; i <= al; i++) {
    curr[0] = i;
    let rowMin = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= bl; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[bl];
}

function scoreTokenInField(token, rawField) {
  const field = normText(rawField);
  if (!field || !token) return 0;

  if (field === token) return 115;
  if (field.startsWith(token)) return 102;

  // Partial substring match (highest practical priority for partial email matching)
  const subIdx = field.indexOf(token);
  if (subIdx >= 0) {
    const prevChar = field[subIdx - 1] || '';
    const boundaryBonus = /[@._\-\s+]/.test(prevChar) ? 7 : 0;
    return 86 + boundaryBonus - Math.min(8, subIdx * 0.25);
  }

  // Typo-tolerant Levenshtein match against email/name segments & sliding windows
  let bestTypo = 0;
  if (token.length >= 3) {
    const maxDist = token.length >= 6 ? 2 : 1;
    const parts = field.split(/[@._\-\s+]+/).filter(Boolean);
    for (const part of parts) {
      if (part.length < 2) continue;
      const dFull = levenshteinBounded(token, part, maxDist);
      if (dFull <= maxDist) {
        bestTypo = Math.max(bestTypo, 76 - dFull * 11);
      }
      if (part.length > token.length) {
        for (let start = 0; start <= part.length - token.length; start++) {
          const slice = part.slice(start, start + token.length);
          const dWin = levenshteinBounded(token, slice, maxDist);
          if (dWin <= maxDist) {
            const bBonus = start === 0 ? 4 : 0;
            bestTypo = Math.max(bestTypo, 70 + bBonus - dWin * 11);
          }
        }
      }
    }
  }

  // Ordered fuzzy subsequence match (e.g. "sck" or "shck" -> "scheeck")
  let subseqScore = 0;
  if (token.length >= 2) {
    let ti = 0;
    let firstHit = -1;
    let lastHit = -1;
    let consecutive = 0;
    let maxConsecutive = 0;
    for (let fi = 0; fi < field.length && ti < token.length; fi++) {
      if (field[fi] === token[ti]) {
        if (firstHit < 0) firstHit = fi;
        if (lastHit === fi - 1) {
          consecutive += 1;
          if (consecutive > maxConsecutive) maxConsecutive = consecutive;
        } else {
          consecutive = 1;
        }
        lastHit = fi;
        ti += 1;
      }
    }
    if (ti === token.length) {
      const span = lastHit - firstHit + 1;
      const compactness = token.length / Math.max(1, span);
      // Require reasonable compactness so random scattered characters don't pollute results
      if (compactness >= 0.42 || maxConsecutive >= Math.min(3, token.length)) {
        subseqScore = Math.round(44 + compactness * 24 + Math.min(10, maxConsecutive * 3));
      }
    }
  }

  return Math.max(bestTypo, subseqScore);
}

function scoreEntry(rawQuery, weightedFields) {
  const tokens = normText(rawQuery).trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return 1;
  let total = 0;
  for (const tok of tokens) {
    let bestForToken = 0;
    for (const [val, weight] of weightedFields) {
      if (!val) continue;
      const s = scoreTokenInField(tok, val);
      if (s > 0) {
        bestForToken = Math.max(bestForToken, s * weight);
      }
    }
    if (bestForToken <= 0) return 0;
    total += bestForToken;
  }
  return total / tokens.length;
}

function HighlightMatch({ text, query }) {
  const str = String(text || '');
  const tokens = normText(query).trim().split(/\s+/).filter(Boolean);
  if (!str || tokens.length === 0) return str;
  const lower = normText(str);
  // Highlight the longest matching partial substring token
  let bestStart = -1;
  let bestLen = 0;
  for (const tok of tokens) {
    const idx = lower.indexOf(tok);
    if (idx >= 0 && tok.length > bestLen) {
      bestStart = idx;
      bestLen = tok.length;
    }
  }
  if (bestStart < 0 || bestLen === 0) return str;
  return (
    <>
      {str.slice(0, bestStart)}
      <mark className="ax-fuzzy-hl">{str.slice(bestStart, bestStart + bestLen)}</mark>
      {str.slice(bestStart + bestLen)}
    </>
  );
}

export function AdminDashboard({ staffRole, onOpenUser, onOpenEvent, onStaffRoleChanged, onToast }) {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('takedowns');
  const [busyKey, setBusyKey] = useState('');
  const [confirmKey, setConfirmKey] = useState('');
  const [previewImg, setPreviewImg] = useState(null);

  // Moderator assign form (with unified fuzzy email/member autocomplete)
  const [selectedEntry, setSelectedEntry] = useState(null);
  const [modEmail, setModEmail] = useState('');
  const [modRole, setModRole] = useState('moderator');
  const [fuzzyOpen, setFuzzyOpen] = useState(false);
  const [fuzzyActiveIdx, setFuzzyActiveIdx] = useState(0);
  const fuzzyBoxRef = useRef(null);

  // Users & Waitlist fuzzy search
  const [userSearch, setUserSearch] = useState('');
  const [waitlistSearch, setWaitlistSearch] = useState('');
  const [bulkInviteProgress, setBulkInviteProgress] = useState('');
  const [bulkInviteMessage, setBulkInviteMessage] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAdminDashboard();
      setData(res);
    } catch (err) {
      onToast(err.message);
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    if (staffRole?.isModerator) {
      load();
    } else {
      setLoading(false);
    }
  }, [staffRole?.isModerator, load]);

  // Close fuzzy dropdown on outside click
  useEffect(() => {
    if (!fuzzyOpen) return;
    const onDocDown = (e) => {
      if (fuzzyBoxRef.current && !fuzzyBoxRef.current.contains(e.target)) {
        setFuzzyOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, [fuzzyOpen]);

  const kpis = data?.kpis || {};
  const takedowns = data?.takedowns || [];
  const staff = data?.staff || [];
  const users = data?.users || [];
  const waitlist = data?.waitlist || [];
  const auditLogs = data?.auditLogs || [];
  const isAdmin = Boolean(data?.me?.isAdmin || staffRole?.isAdmin);

  // Unified searchable directory (registered Members + Waitlist signups, deduplicated by email)
  const directoryEntries = useMemo(() => {
    const byEmail = new Map();
    const list = [];
    for (const u of users) {
      const em = String(u.email || '').trim().toLowerCase();
      const entry = {
        key: `u:${u.uid}`,
        source: 'member',
        uid: u.uid,
        username: u.username || '',
        displayName: u.displayName || '',
        email: em,
        avatarUrl: u.avatarUrl || '',
        role: u.role || null,
        position: 0
      };
      if (em) byEmail.set(em, entry);
      list.push(entry);
    }
    for (const w of waitlist) {
      const em = String(w.email || '').trim().toLowerCase();
      if (!em || byEmail.has(em)) continue;
      const entry = {
        key: `w:${w.id}`,
        source: 'waitlist',
        uid: '',
        username: '',
        displayName: w.displayName || '',
        email: em,
        avatarUrl: w.avatarUrl || '',
        role: w.role || null,
        position: w.position || 0
      };
      byEmail.set(em, entry);
      list.push(entry);
    }
    return list;
  }, [users, waitlist]);

  const fuzzySuggestions = useMemo(() => {
    const q = modEmail.trim();
    if (!q) {
      return directoryEntries.slice(0, 12);
    }
    return directoryEntries
      .map((entry) => ({
        entry,
        score: scoreEntry(q, [
          [entry.email, 1.15],
          [entry.displayName, 1.0],
          [entry.username, 1.0]
        ])
      }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 14)
      .map((x) => x.entry);
  }, [directoryEntries, modEmail]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim();
    if (!q) return users;
    return users
      .map((u) => ({
        item: u,
        score: scoreEntry(q, [
          [u.email, 1.15],
          [u.username, 1.05],
          [u.displayName, 1.0]
        ])
      }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.item);
  }, [users, userSearch]);

  const filteredWaitlist = useMemo(() => {
    const q = waitlistSearch.trim();
    if (!q) return waitlist;
    return waitlist
      .map((w) => ({
        item: w,
        score: scoreEntry(q, [
          [w.email, 1.15],
          [w.displayName, 1.0],
          [w.position ? `#${w.position}` : '', 0.8],
          [w.whitelisted ? 'vip invited whitelisted' : '', 0.7]
        ])
      }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.item);
  }, [waitlist, waitlistSearch]);

  const uninvitedWaitlistCount = useMemo(
    () => waitlist.filter((w) => !w.whitelisted && w.role !== 'owner').length,
    [waitlist]
  );

  if (!staffRole?.isModerator) {
    return (
      <div className="ax-card">
        <div className="ax-card-body" style={{ padding: 36, textAlign: 'center' }}>
          <Shield size={28} color="var(--crimson)" style={{ marginBottom: 8 }} />
          <div style={{ fontWeight: 700, fontSize: 15 }}>{t('admin.noAccess')}</div>
        </div>
      </div>
    );
  }

  async function runAction(key, fn, successMsg) {
    setBusyKey(key);
    try {
      await fn();
      setConfirmKey('');
      if (successMsg) onToast(successMsg);
      await load();
      onStaffRoleChanged?.();
    } catch (err) {
      onToast(err.message);
    } finally {
      setBusyKey('');
    }
  }

  function handleSelectSuggestion(entry) {
    setSelectedEntry(entry);
    setModEmail(entry.email);
    setFuzzyOpen(false);
    setFuzzyActiveIdx(0);
  }

  async function handleAssignStaff(e) {
    e.preventDefault();
    const cleanEmail = modEmail.trim().toLowerCase();
    const matched =
      (selectedEntry && selectedEntry.email === cleanEmail ? selectedEntry : null) ||
      directoryEntries.find((x) => x.email === cleanEmail) ||
      null;
    if (!cleanEmail && !matched?.uid) return;
    await runAction(
      'assign-staff',
      () =>
        adminSetStaffRole({
          email: cleanEmail,
          uid: matched?.uid || '',
          username: matched?.username || matched?.displayName || '',
          role: modRole
        }),
      t('admin.modRoleUpdated')
    );
    setModEmail('');
    setSelectedEntry(null);
    setFuzzyOpen(false);
  }

  async function handleInviteAllPending() {
    setBusyKey('bulk-invite-all');
    setConfirmKey('');
    let totalInvited = 0;
    let totalTarget = uninvitedWaitlistCount;
    const failedEmails = [];
    const noteText = bulkInviteMessage.trim();
    try {
      setBulkInviteProgress(`0 / ${totalTarget}`);
      for (let round = 0; round < 60; round += 1) {
        const res = await adminWhitelistAllPending({
          limit: 25,
          excludeEmails: failedEmails,
          customMessage: noteText
        });
        if (round === 0 && typeof res.totalPendingBefore === 'number' && res.totalPendingBefore > 0) {
          totalTarget = res.totalPendingBefore;
        }
        totalInvited += Number(res.invitedCount || 0);
        if (Array.isArray(res.failedEmails) && res.failedEmails.length > 0) {
          failedEmails.push(...res.failedEmails);
        }
        setBulkInviteProgress(`${totalInvited} / ${totalTarget}`);
        if (!res.remainingCount || res.remainingCount <= 0) break;
      }
      if (totalInvited === 0 && failedEmails.length === 0) {
        onToast(t('admin.inviteAllNoneToast'));
      } else if (failedEmails.length > 0) {
        onToast(`${totalInvited} ${t('admin.inviteAllDoneToast')} (${failedEmails.length} failed)`);
      } else {
        onToast(`${totalInvited} ${t('admin.inviteAllDoneToast')}!`);
        setBulkInviteMessage('');
      }
      await load();
      onStaffRoleChanged?.();
    } catch (err) {
      onToast(err.message);
      if (totalInvited > 0) await load();
    } finally {
      setBusyKey('');
      setBulkInviteProgress('');
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* HEADER + KPIs */}
      <div className="ax-card dark" style={{ marginBottom: 0 }}>
        <div className="ax-card-head">
          <div>
            <span className="ax-section-eyebrow" style={{ color: '#f59e0b' }}>
              {t('admin.eyebrow')}
            </span>
            <h1 className="ax-card-title" style={{ color: '#fff', fontSize: 20 }}>
              <Shield size={18} color="#f59e0b" /> {t('admin.title')}
              <span className="ax-role-pill mono" style={{ marginLeft: 6 }}>
                {(staffRole.role || 'mod').toUpperCase()}
              </span>
            </h1>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {isAdmin && (
              <button
                type="button"
                className="ax-btn ax-btn-ghost-dark ax-btn-sm"
                disabled={busyKey === 'sync-agenda'}
                onClick={() =>
                  runAction(
                    'sync-agenda',
                    () => adminSyncAgenda(),
                    'Luxembourg Agenda synced!'
                  )
                }
              >
                <Calendar size={13} /> {busyKey === 'sync-agenda' ? 'Syncing...' : 'Sync Agenda'}
              </button>
            )}
            <button
              type="button"
              className="ax-btn ax-btn-ghost-dark ax-btn-sm"
              onClick={load}
              disabled={loading}
            >
              <RefreshCw size={13} className={loading ? 'ax-spin' : ''} /> {t('admin.refresh')}
            </button>
          </div>
        </div>

        <div className="ax-card-body">
          {loading && !data ? (
            <div style={{ color: '#a1a1aa', padding: 14 }}>{t('common.loading')}</div>
          ) : (
            <div className="ax-kpi-grid">
              <div className="ax-kpi-card" onClick={() => setTab('users')}>
                <div className="ax-kpi-top">
                  <Users size={15} color="#f59e0b" />
                  <span>{t('admin.kpiUsers')}</span>
                </div>
                <div className="ax-kpi-val">{kpis.users ?? 0}</div>
                <div
                  className="ax-kpi-sub mono"
                  onClick={(e) => {
                    e.stopPropagation();
                    setTab('waitlist');
                  }}
                >
                  <ListChecks size={11} /> {kpis.waitlist ?? 0} {t('admin.kpiWaitlist')}
                </div>
              </div>

              <div className="ax-kpi-card">
                <div className="ax-kpi-top">
                  <Camera size={15} color="#38bdf8" />
                  <span>{t('admin.kpiPictures')}</span>
                </div>
                <div className="ax-kpi-val">{kpis.picturesTotal ?? 0}</div>
                <div className="ax-kpi-sub mono">
                  {kpis.picturesActive ?? 0} live · {kpis.picturesHidden ?? 0} {t('admin.hidden')}
                </div>
              </div>

              <div className="ax-kpi-card">
                <div className="ax-kpi-top">
                  <Calendar size={15} color="#a78bfa" />
                  <span>{t('admin.kpiEvents')}</span>
                </div>
                <div className="ax-kpi-val">{kpis.events ?? 0}</div>
                <div className="ax-kpi-sub mono">
                  {kpis.agenda ?? 0} {t('admin.kpiAgenda')}
                </div>
              </div>

              <div className="ax-kpi-card">
                <div className="ax-kpi-top">
                  <MessageSquare size={15} color="#34d399" />
                  <span>{t('admin.kpiComments')}</span>
                </div>
                <div className="ax-kpi-val">{kpis.comments ?? 0}</div>
                <div className="ax-kpi-sub mono">
                  {kpis.commentsBreakdown?.photos ?? 0}p · {kpis.commentsBreakdown?.guestbook ?? 0}gb ·{' '}
                  {kpis.commentsBreakdown?.shoutbox ?? 0}sh
                </div>
              </div>

              <div className="ax-kpi-card">
                <div className="ax-kpi-top">
                  <Flame size={15} color="#fb7185" />
                  <span>{t('admin.kpiReactions')}</span>
                </div>
                <div className="ax-kpi-val">{kpis.reactions ?? 0}</div>
                <div className="ax-kpi-sub mono">🔥 😎 ❤️</div>
              </div>

              <div
                className={`ax-kpi-card ${kpis.takedownsOpen > 0 ? 'alert' : ''}`}
                onClick={() => setTab('takedowns')}
              >
                <div className="ax-kpi-top">
                  <Flag size={15} color={kpis.takedownsOpen > 0 ? '#ef4444' : '#a1a1aa'} />
                  <span>{t('admin.kpiTakedowns')}</span>
                </div>
                <div className="ax-kpi-val" style={{ color: kpis.takedownsOpen > 0 ? '#ef4444' : '#fff' }}>
                  {kpis.takedownsOpen ?? 0}
                </div>
                <div className="ax-kpi-sub mono">erofuelen</div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* SECTION TABS */}
      <div className="ax-card" style={{ marginBottom: 0 }}>
        <div className="ax-card-head" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div className="ax-pill-group" style={{ flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`ax-pill-tab ${tab === 'takedowns' ? 'active' : ''}`}
              onClick={() => setTab('takedowns')}
            >
              <Flag size={12} />
              {t('admin.tabTakedowns')}
              <span className={`ax-count-badge ${takedowns.length === 0 ? 'is-zero' : ''}`}>{takedowns.length}</span>
            </button>
            <button
              type="button"
              className={`ax-pill-tab ${tab === 'moderators' ? 'active' : ''}`}
              onClick={() => setTab('moderators')}
            >
              <Shield size={12} />
              {t('admin.tabModerators')}
              <span className={`ax-count-badge ${staff.length === 0 ? 'is-zero' : ''}`}>{staff.length}</span>
            </button>
            <button
              type="button"
              className={`ax-pill-tab ${tab === 'users' ? 'active' : ''}`}
              onClick={() => setTab('users')}
            >
              <Users size={12} />
              {t('admin.tabUsers')}
              <span className={`ax-count-badge ${users.length === 0 ? 'is-zero' : ''}`}>{users.length}</span>
            </button>
            <button
              type="button"
              className={`ax-pill-tab ${tab === 'waitlist' ? 'active' : ''}`}
              onClick={() => setTab('waitlist')}
            >
              <ListChecks size={12} />
              {t('admin.tabWaitlist')}
              <span className={`ax-count-badge ${waitlist.length === 0 ? 'is-zero' : ''}`}>{waitlist.length}</span>
            </button>
            <button
              type="button"
              className={`ax-pill-tab ${tab === 'logs' ? 'active' : ''}`}
              onClick={() => setTab('logs')}
            >
              <Clock size={12} />
              {t('admin.tabLogs')}
              <span className={`ax-count-badge ${auditLogs.length === 0 ? 'is-zero' : ''}`}>{auditLogs.length}</span>
            </button>
          </div>
        </div>

        <div className="ax-card-body">
          {/* TAB 1: TAKEDOWNS ("EROFUELEN") */}
          {tab === 'takedowns' && (
            <div>
              {takedowns.length === 0 ? (
                <div style={{ padding: '28px 14px', textAlign: 'center', color: 'var(--ink-muted)' }}>
                  <CheckCircle2 size={28} color="var(--live-green)" style={{ marginBottom: 8 }} />
                  <div style={{ fontWeight: 600, color: 'var(--ink)' }}>{t('admin.takedownsEmpty')}</div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {takedowns.map((item) => {
                    const delKey = `del-pic-${item.picId}`;
                    const restKey = `rest-pic-${item.picId}`;
                    return (
                      <div key={item.picId} className="ax-takedown-row">
                        <img
                          src={item.thumbUrl || item.imgUrl}
                          alt={item.eventName}
                          className="ax-takedown-thumb"
                          onClick={() => setPreviewImg(item)}
                          title="Click to inspect full image"
                        />
                        <div style={{ flex: 1, minWidth: 200 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <span className="mono" style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--crimson)' }}>
                              #{String(item.seq || item.picId).padStart(3, '0')}
                            </span>
                            <strong style={{ fontSize: 14 }}>
                              {item.locationName} — {item.eventName}
                            </strong>
                            {item.hidden && (
                              <span className="ax-tag-pill ax-tag-single" style={{ fontSize: 9.5 }}>
                                {t('admin.hidden').toUpperCase()}
                              </span>
                            )}
                          </div>

                          <div style={{ fontSize: 12, color: 'var(--ink-secondary)', marginTop: 3 }}>
                            {t('admin.uploadedBy')}:{' '}
                            {item.uploaderUid ? (
                              <a onClick={() => onOpenUser(item.uploaderUid)}>@{item.uploaderName}</a>
                            ) : (
                              <strong>{item.uploaderName}</strong>
                            )}
                            {item.eventId && (
                              <>
                                {' · '}
                                <a onClick={() => onOpenEvent(item.eventId)}>{t('photo.eventGallery')} →</a>
                              </>
                            )}
                          </div>

                          {item.caption && (
                            <div style={{ fontSize: 12, color: 'var(--ink)', marginTop: 4, fontStyle: 'italic' }}>
                              “{item.caption}”
                            </div>
                          )}

                          {item.flags.length > 0 && (
                            <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 4 }}>
                              {item.flags.map((fl) => (
                                <div key={fl.id} className="ax-takedown-flag">
                                  <Flag size={11} color="var(--crimson)" />
                                  <span>
                                    <strong>{t('admin.reportedBy')}:</strong>{' '}
                                    {fl.reporterUid ? (
                                      <a onClick={() => onOpenUser(fl.reporterUid)}>@{fl.reporterName}</a>
                                    ) : (
                                      fl.reporterName
                                    )}{' '}
                                    — {fl.reason}
                                  </span>
                                  <span className="mono" style={{ marginLeft: 'auto', fontSize: 10, color: 'var(--ink-muted)' }}>
                                    {formatTimestamp(fl.createdAt)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, justifyContent: 'center', minWidth: 152 }}>
                          <button
                            type="button"
                            className="ax-btn ax-btn-outline ax-btn-sm"
                            disabled={busyKey === restKey || busyKey === delKey}
                            onClick={() =>
                              runAction(restKey, () => modRestorePicture(item.picId), t('admin.modRestored'))
                            }
                          >
                            <RotateCcw size={13} /> {t('admin.restorePhoto')}
                          </button>

                          {confirmKey !== delKey ? (
                            <button
                              type="button"
                              className="ax-btn ax-btn-crimson ax-btn-sm"
                              disabled={busyKey === delKey}
                              onClick={() => setConfirmKey(delKey)}
                            >
                              <Trash2 size={13} /> {t('admin.deletePhotoPerm')}
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="ax-btn ax-btn-dark ax-btn-sm"
                              disabled={busyKey === delKey}
                              onClick={() =>
                                runAction(delKey, () => modDeletePicture(item.picId), t('admin.modDeleted'))
                              }
                            >
                              <Trash2 size={13} /> {t('admin.confirmDeleteAccount')}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: MODERATORS & ADMINS */}
          {tab === 'moderators' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {isAdmin && (
                <form onSubmit={handleAssignStaff} className="ax-mod-assign-box">
                  <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <UserPlus size={15} color="var(--crimson)" /> {t('admin.addModTitle')}
                  </div>
                  <div className="ax-mod-assign-grid">
                    <div ref={fuzzyBoxRef} className="ax-fuzzy-wrap">
                      <Search size={14} className="ax-fuzzy-icon" />
                      <input
                        type="text"
                        className="ax-input ax-fuzzy-input"
                        autoComplete="off"
                        required
                        placeholder={t('admin.fuzzyPlaceholder')}
                        value={modEmail}
                        onFocus={() => setFuzzyOpen(true)}
                        onChange={(e) => {
                          setModEmail(e.target.value);
                          setSelectedEntry(null);
                          setFuzzyOpen(true);
                          setFuzzyActiveIdx(0);
                        }}
                        onKeyDown={(e) => {
                          if (!fuzzyOpen || fuzzySuggestions.length === 0) return;
                          if (e.key === 'ArrowDown') {
                            e.preventDefault();
                            setFuzzyActiveIdx((i) => Math.min(fuzzySuggestions.length - 1, i + 1));
                          } else if (e.key === 'ArrowUp') {
                            e.preventDefault();
                            setFuzzyActiveIdx((i) => Math.max(0, i - 1));
                          } else if (e.key === 'Enter' && fuzzySuggestions[fuzzyActiveIdx] && !modEmail.includes('@')) {
                            e.preventDefault();
                            handleSelectSuggestion(fuzzySuggestions[fuzzyActiveIdx]);
                          } else if (e.key === 'Escape') {
                            setFuzzyOpen(false);
                          }
                        }}
                      />
                      {modEmail && (
                        <button
                          type="button"
                          className="ax-fuzzy-clear"
                          aria-label={t('common.close')}
                          onClick={() => {
                            setModEmail('');
                            setSelectedEntry(null);
                            setFuzzyActiveIdx(0);
                          }}
                        >
                          <X size={13} />
                        </button>
                      )}

                      {fuzzyOpen && (
                        <div className="ax-fuzzy-dropdown" role="listbox">
                          {fuzzySuggestions.length === 0 ? (
                            <div className="ax-fuzzy-empty">{t('admin.noMatches')}</div>
                          ) : (
                            fuzzySuggestions.map((entry, idx) => (
                              <button
                                key={entry.key}
                                type="button"
                                role="option"
                                aria-selected={idx === fuzzyActiveIdx}
                                className={`ax-fuzzy-item ${idx === fuzzyActiveIdx ? 'is-active' : ''}`}
                                onMouseEnter={() => setFuzzyActiveIdx(idx)}
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  handleSelectSuggestion(entry);
                                }}
                              >
                                {entry.avatarUrl ? (
                                  <img src={entry.avatarUrl} alt="" className="ax-fuzzy-avatar" />
                                ) : (
                                  <span className="ax-waitlist-initial-dot">
                                    {(entry.displayName || entry.username || entry.email || '?').slice(0, 1).toUpperCase()}
                                  </span>
                                )}
                                <div className="ax-fuzzy-meta">
                                  <div className="ax-fuzzy-top">
                                    <strong>
                                      <HighlightMatch
                                        text={entry.displayName || (entry.username ? `@${entry.username}` : entry.email.split('@')[0])}
                                        query={modEmail}
                                      />
                                    </strong>
                                    <span className={`ax-fuzzy-badge ${entry.source === 'waitlist' ? 'is-waitlist' : ''}`}>
                                      {entry.source === 'waitlist'
                                        ? `${t('admin.sourceWaitlist')}${entry.position ? ` #${entry.position}` : ''}`
                                        : t('admin.sourceMember')}
                                    </span>
                                    {entry.role && (
                                      <span className={`ax-staff-badge ${entry.role}`}>{entry.role.toUpperCase()}</span>
                                    )}
                                  </div>
                                  <div className="ax-fuzzy-email mono">
                                    <HighlightMatch text={entry.email} query={modEmail} />
                                  </div>
                                </div>
                              </button>
                            ))
                          )}
                        </div>
                      )}
                    </div>

                    <select
                      className="ax-select"
                      value={modRole}
                      onChange={(e) => setModRole(e.target.value)}
                    >
                      <option value="moderator">{t('admin.roleModerator')}</option>
                      <option value="admin">{t('admin.roleAdmin')}</option>
                    </select>

                    <button
                      type="submit"
                      className="ax-btn ax-btn-crimson"
                      disabled={busyKey === 'assign-staff' || !modEmail.trim()}
                    >
                      <Shield size={13} /> {t('admin.addStaffBtn')}
                    </button>
                  </div>
                </form>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {staff.map((s) => (
                  <div key={s.email} className="ax-staff-row">
                    <UserAvatar
                      uid={s.uid || ''}
                      fallback={s.avatarUrl || ''}
                      gender={s.gender}
                      alt={s.username}
                      onClick={() => s.uid && onOpenUser(s.uid)}
                      style={{ width: 38, height: 38, borderRadius: '50%', objectFit: 'cover', cursor: s.uid ? 'pointer' : 'default' }}
                    />
                    <div style={{ flex: 1, minWidth: 160 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: 13.5 }}>@{s.username || (s.email || '').split('@')[0]}</strong>
                        <span className={`ax-staff-badge ${s.role || 'moderator'}`}>
                          {s.role === 'owner' ? t('admin.roleOwner') : String(s.role || 'moderator').toUpperCase()}
                        </span>
                      </div>
                      <div className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                        {s.email}
                        {s.addedByEmail ? ` · + ${s.addedByEmail}` : ''}
                      </div>
                    </div>

                    {isAdmin && !s.isOwner && (
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="ax-btn ax-btn-outline ax-btn-sm"
                          disabled={busyKey === `role-${s.email}`}
                          onClick={() =>
                            runAction(
                              `role-${s.email}`,
                              () =>
                                adminSetStaffRole({
                                  email: s.email,
                                  uid: s.uid,
                                  username: s.username,
                                  role: s.role === 'admin' ? 'moderator' : 'admin'
                                }),
                              t('admin.modRoleUpdated')
                            )
                          }
                        >
                          {s.role === 'admin' ? '→ Mod' : '→ Admin'}
                        </button>
                        <button
                          type="button"
                          className="ax-btn ax-btn-outline ax-btn-sm"
                          style={{ color: 'var(--crimson)', borderColor: 'rgba(224,30,36,0.4)' }}
                          disabled={busyKey === `revoke-${s.email}`}
                          onClick={() =>
                            runAction(
                              `revoke-${s.email}`,
                              () => adminSetStaffRole({ email: s.email, role: 'none' }),
                              t('admin.modRoleUpdated')
                            )
                          }
                        >
                          <Trash2 size={12} /> {t('admin.revoke')}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: USERS DIRECTORY & MODERATION */}
          {tab === 'users' && (
            <div>
              <div style={{ position: 'relative', marginBottom: 12 }}>
                <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--ink-muted)' }} />
                <input
                  className="ax-input"
                  style={{ paddingLeft: 32 }}
                  placeholder={t('admin.searchUsers')}
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {filteredUsers.map((u) => {
                  const delUKey = `del-u-${u.uid}`;
                  const avUKey = `av-u-${u.uid}`;
                  const isOwnerUser = u.role === 'owner';
                  return (
                    <div key={u.uid} className="ax-staff-row">
                      <UserAvatar
                        uid={u.uid}
                        fallback={u.avatarUrl}
                        alt={u.username}
                        onClick={() => onOpenUser(u.uid)}
                        style={{ width: 38, height: 38, borderRadius: '50%', objectFit: 'cover', cursor: 'pointer' }}
                      />
                      <div style={{ flex: 1, minWidth: 160 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <a onClick={() => onOpenUser(u.uid)} style={{ fontWeight: 700, fontSize: 13.5 }}>
                            @{u.username}
                          </a>
                          <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                            {u.age}{u.gender === 'f' ? '♀' : u.gender === 'm' ? '♂' : ''}
                          </span>
                          {u.role && <span className={`ax-staff-badge ${u.role}`}>{u.role.toUpperCase()}</span>}
                        </div>
                        <div className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                          <HighlightMatch text={u.displayName || '—'} query={userSearch} /> ·{' '}
                          <HighlightMatch text={u.email || u.uid.slice(0, 10)} query={userSearch} />
                        </div>
                      </div>

                      {!isOwnerUser && (
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {isAdmin && u.email && (
                            <button
                              type="button"
                              className="ax-btn ax-btn-outline ax-btn-sm"
                              disabled={busyKey === `mod-${u.uid}`}
                              onClick={() =>
                                runAction(
                                  `mod-${u.uid}`,
                                  () =>
                                    adminSetStaffRole({
                                      email: u.email,
                                      uid: u.uid,
                                      username: u.username,
                                      role: u.role ? 'none' : 'moderator'
                                    }),
                                  t('admin.modRoleUpdated')
                                )
                              }
                            >
                              <Shield size={12} /> {u.role ? t('admin.removeMod') : t('admin.makeMod')}
                            </button>
                          )}

                          <button
                            type="button"
                            className="ax-btn ax-btn-outline ax-btn-sm"
                            title={t('admin.clearAvatar')}
                            disabled={busyKey === avUKey}
                            onClick={() =>
                              runAction(avUKey, () => modClearUserAvatar(u.uid), t('admin.modDeleted'))
                            }
                          >
                            <ImageOff size={12} />
                          </button>

                          {confirmKey !== delUKey ? (
                            <button
                              type="button"
                              className="ax-btn ax-btn-outline ax-btn-sm"
                              style={{ color: 'var(--crimson)', borderColor: 'rgba(224,30,36,0.4)' }}
                              onClick={() => setConfirmKey(delUKey)}
                            >
                              <Trash2 size={12} /> {t('admin.deleteAccount')}
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="ax-btn ax-btn-crimson ax-btn-sm"
                              disabled={busyKey === delUKey}
                              onClick={() =>
                                runAction(delUKey, () => modDeleteUser(u.uid), t('admin.modDeleted'))
                              }
                            >
                              <Trash2 size={12} /> {t('admin.confirmDeleteAccount')}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: WAITLIST DIRECTORY (FUZZY EMAIL & NAME SEARCH) */}
          {tab === 'waitlist' && (
            <div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
                <div style={{ position: 'relative', flex: '1 1 220px' }}>
                  <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--ink-muted)' }} />
                  <input
                    className="ax-input"
                    style={{ paddingLeft: 32, paddingRight: waitlistSearch ? 30 : 10 }}
                    placeholder={t('admin.searchWaitlist')}
                    value={waitlistSearch}
                    onChange={(e) => setWaitlistSearch(e.target.value)}
                  />
                  {waitlistSearch && (
                    <button
                      type="button"
                      className="ax-fuzzy-clear"
                      aria-label={t('common.close')}
                      onClick={() => setWaitlistSearch('')}
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                {isAdmin && uninvitedWaitlistCount > 0 && (
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexShrink: 0 }}>
                    <button
                      type="button"
                      className={`ax-btn ${confirmKey === 'bulk-invite-all' ? 'ax-btn-outline' : 'ax-btn-crimson'} ax-btn-sm`}
                      disabled={busyKey === 'bulk-invite-all'}
                      onClick={() =>
                        setConfirmKey(confirmKey === 'bulk-invite-all' ? '' : 'bulk-invite-all')
                      }
                    >
                      <Mail size={13} />{' '}
                      {busyKey === 'bulk-invite-all'
                        ? `${t('admin.inviteAllProgress')} (${bulkInviteProgress})`
                        : `${t('admin.inviteAllBtn')} (${uninvitedWaitlistCount})`}
                    </button>
                  </div>
                )}
              </div>

              {isAdmin && confirmKey === 'bulk-invite-all' && uninvitedWaitlistCount > 0 && (
                <div
                  style={{
                    marginBottom: 14,
                    padding: 12,
                    borderRadius: 10,
                    background: 'rgba(24, 24, 27, 0.03)',
                    border: '1px solid rgba(224, 30, 36, 0.25)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <label
                      htmlFor="ax-bulk-invite-note"
                      style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--ink)' }}
                    >
                      {t('admin.inviteAllNoteLabel')}
                    </label>
                    <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                      {bulkInviteMessage.length} / 1200
                    </span>
                  </div>
                  <textarea
                    id="ax-bulk-invite-note"
                    className="ax-input"
                    rows={3}
                    maxLength={1200}
                    style={{ resize: 'vertical', minHeight: 74, lineHeight: 1.45 }}
                    placeholder={t('admin.inviteAllNotePlaceholder')}
                    value={bulkInviteMessage}
                    onChange={(e) => setBulkInviteMessage(e.target.value)}
                  />
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      className="ax-btn ax-btn-outline ax-btn-sm"
                      onClick={() => setConfirmKey('')}
                    >
                      <X size={13} /> {t('common.cancel')}
                    </button>
                    <button
                      type="button"
                      className="ax-btn ax-btn-crimson ax-btn-sm"
                      disabled={busyKey === 'bulk-invite-all'}
                      onClick={handleInviteAllPending}
                    >
                      <CheckCircle2 size={13} /> {t('admin.inviteAllSendBtn')} ({uninvitedWaitlistCount})
                    </button>
                  </div>
                </div>
              )}

              {filteredWaitlist.length === 0 ? (
                <div style={{ padding: 20, textAlign: 'center', color: 'var(--ink-muted)' }}>
                  {t('admin.noMatches')}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                  {filteredWaitlist.map((w) => {
                    const isOwnerW = w.role === 'owner';
                    const modKey = `w-mod-${w.id}`;
                    const invKey = `w-inv-${w.id}`;
                    const revKey = `w-rev-${w.id}`;
                    return (
                      <div key={w.id} className="ax-staff-row">
                        {w.avatarUrl ? (
                          <img
                            src={w.avatarUrl}
                            alt={w.displayName || w.email}
                            style={{ width: 38, height: 38, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                          />
                        ) : (
                          <span className="ax-waitlist-initial-dot is-lg">
                            {(w.displayName || w.email || '?').slice(0, 1).toUpperCase()}
                          </span>
                        )}
                        <div style={{ flex: 1, minWidth: 160 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            {w.position > 0 && (
                              <span className="mono" style={{ fontSize: 11, fontWeight: 700, color: 'var(--crimson)' }}>
                                #{w.position}
                              </span>
                            )}
                            <strong style={{ fontSize: 13.5 }}>
                              <HighlightMatch text={w.displayName || w.email.split('@')[0]} query={waitlistSearch} />
                            </strong>
                            {w.whitelisted && (
                              <span className="ax-staff-badge vip">{t('admin.vipBadge')}</span>
                            )}
                            {w.role && <span className={`ax-staff-badge ${w.role}`}>{w.role.toUpperCase()}</span>}
                          </div>
                          <div className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                            <HighlightMatch text={w.email} query={waitlistSearch} />
                            {w.createdAt ? ` · ${formatTimestamp(w.createdAt)}` : ''}
                            {w.whitelisted && w.invitedAt ? ` · ✉ ${formatTimestamp(w.invitedAt)}` : ''}
                          </div>
                        </div>

                        {isAdmin && !isOwnerW && (
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                            <button
                              type="button"
                              className={`ax-btn ${w.whitelisted ? 'ax-btn-outline' : 'ax-btn-crimson'} ax-btn-sm`}
                              disabled={busyKey === invKey || busyKey === revKey}
                              onClick={() =>
                                runAction(
                                  invKey,
                                  () =>
                                    adminWhitelistWaitlistUser({
                                      email: w.email,
                                      displayName: w.displayName || '',
                                      lang: w.lang || 'lu'
                                    }),
                                  `${t('admin.inviteSentToast')} (${w.email})`
                                )
                              }
                            >
                              <Mail size={12} /> {w.whitelisted ? t('admin.resendInviteBtn') : t('admin.inviteBtn')}
                            </button>

                            {w.whitelisted && (
                              <button
                                type="button"
                                className="ax-btn ax-btn-outline ax-btn-sm"
                                title={t('admin.revokeWhitelist')}
                                style={{ color: 'var(--crimson)', borderColor: 'rgba(224,30,36,0.35)' }}
                                disabled={busyKey === revKey || busyKey === invKey}
                                onClick={() =>
                                  runAction(
                                    revKey,
                                    () => adminRevokeWhitelistUser(w.email),
                                    t('admin.whitelistRevokedToast')
                                  )
                                }
                              >
                                <X size={12} />
                              </button>
                            )}

                            <button
                              type="button"
                              className="ax-btn ax-btn-outline ax-btn-sm"
                              disabled={busyKey === modKey}
                              onClick={() =>
                                runAction(
                                  modKey,
                                  () =>
                                    adminSetStaffRole({
                                      email: w.email,
                                      uid: '',
                                      username: w.displayName || w.email.split('@')[0],
                                      role: w.role ? 'none' : 'moderator'
                                    }),
                                  t('admin.modRoleUpdated')
                                )
                              }
                            >
                              <Shield size={12} /> {w.role ? t('admin.removeMod') : t('admin.makeMod')}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: MODERATION AUDIT LOG */}
          {tab === 'logs' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {auditLogs.length === 0 ? (
                <div style={{ padding: 20, textAlign: 'center', color: 'var(--ink-muted)' }}>—</div>
              ) : (
                auditLogs.map((l) => (
                  <div key={l.id} className="ax-log-row">
                    <span className="mono ax-log-action">{l.action}</span>
                    <span style={{ fontSize: 12.5 }}>
                      <strong>{l.actorEmail}</strong> → <code>{l.target}</code>
                      {l.details ? ` · ${l.details}` : ''}
                    </span>
                    <span className="mono" style={{ marginLeft: 'auto', fontSize: 10.5, color: 'var(--ink-muted)' }}>
                      {formatTimestamp(l.createdAt)}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* FULL-SIZE TAKEDOWN IMAGE PREVIEW MODAL */}
      {previewImg && (
        <div className="ax-modal-backdrop ax-compose-backdrop" onClick={() => setPreviewImg(null)}>
          <div className="ax-modal" style={{ maxWidth: 720, background: '#111114' }} onClick={(e) => e.stopPropagation()}>
            <div className="ax-modal-head">
              <strong>{previewImg.locationName} — {previewImg.eventName}</strong>
              <button type="button" className="ax-btn ax-btn-ghost-dark ax-btn-sm" onClick={() => setPreviewImg(null)}>
                <X size={14} />
              </button>
            </div>
            <div style={{ padding: 12, textAlign: 'center' }}>
              <img
                src={previewImg.imgUrl}
                alt={previewImg.eventName}
                style={{ maxWidth: '100%', maxHeight: '72vh', borderRadius: 6, objectFit: 'contain' }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
