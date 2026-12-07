import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onRequest } from 'firebase-functions/v2/https';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { setGlobalOptions } from 'firebase-functions/v2';
import { defineSecret } from 'firebase-functions/params';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp, FieldValue } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { getDatabase } from 'firebase-admin/database';
import { LUXEMBOURG_VENUES, resolveCanonicalVenue } from './venues.js';
import {
  sendMagicLinkBrevoEmail,
  sendWaitlistWelcomeEmail,
  sendWhitelistInviteEmail,
  sendAmsUnreadDigestEmail
} from './mailer.js';

const require = createRequire(import.meta.url);
const webpush = require('web-push');

const brevoSmtpKey = defineSecret('BREVO_SMTP_KEY');
const vapidPrivateKey = defineSecret('VAPID_PRIVATE_KEY');

setGlobalOptions({ region: 'europe-west1', timeoutSeconds: 180, memory: '512MiB' });
const projectId = process.env.GCLOUD_PROJECT || 'alex-lu-dev';
initializeApp({
  storageBucket: `${projectId}.firebasestorage.app`,
  databaseURL: `https://${projectId}-default-rtdb.europe-west1.firebasedatabase.app`
});
const db = getFirestore();
const bucket = getStorage().bucket();
const rtdb = getDatabase();
const adminAuth = getAuth();

function dayKey(offsetDays = 0) {
  return new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);
}

function decodeHtml(str = '') {
  return String(str)
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&#8211;/g, '–')
    .replace(/&#8212;/g, '—')
    .replace(/&#8217;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function slugify(str = '') {
  return String(str)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
}

function inferCategoryId(text = '', rawCategory = '') {
  const t = `${text} ${rawCategory}`.toLowerCase();
  if (/pilates|yoga|run|running|marathon|cross[- ]?country|walk|wanderung|hiking|tennis|padel|boulder|sport|fitness|wellness|open air|lake|stausei|outdoor/.test(t)) return 4;
  if (/market|maart|marché|markt|festival|\bbal\b|bal |fuesbal|niklosbal|kiermes|zelt|fest|christmas|noël|chrëscht|wanter/.test(t)) return 3;
  if (/wine|vin|crémant|cremant|food|brunch|coffee|café|cafe|pub|bar|afterwork|cocktail|lounge|tasting|gudde wëllen|gudde wellen|liquid|scott/.test(t)) return 2;
  if (/exhibition|exposition|museum|musée|mudam|villa vauban|casino luxembourg|konschthal|cercle cité|workshop|atelier|cinema|cinéma|theatre|théâtre|comedy|stand-?up|meetup|community|talk|philharmonie/.test(t)) return 5;
  return 1; // Clubs, Concerts & Live
}

function inferSocialTag(text = '', rawCategory = '') {
  const t = `${text} ${rawCategory}`.toLowerCase();
  if (/pilates|yoga|wellness|meditation/.test(t)) return 'Wellness & Fitness';
  if (/run|marathon|cross[- ]?country|walk|wanderung|hiking|tennis|padel|sport/.test(t)) return 'Sport & Outdoors';
  if (/wine|vin|crémant|cremant|food|brunch|coffee|tasting|gastron/.test(t)) return 'Food & Drinks';
  if (/market|maart|marché|markt|christmas|noël|chrëscht|wanter|festival/.test(t)) return 'Markets & Festivals';
  if (/dj|club|party|rave|techno|house|electro|hip-hop|afterwork|soirée|soiree|encore|melusina|gotham|lenox|tulum/.test(t)) return 'Music & Nightlife';
  if (/concert|live|rockhal|den atelier|kulturfabrik|rotondes|philharmonie|band|showcase/.test(t)) return 'Live & Concerts';
  if (/exhibition|exposition|museum|musée|mudam|villa vauban|konschthal|art|cinema|cinéma|theatre|théâtre|comedy/.test(t)) return 'Art & Culture';
  return rawCategory && rawCategory !== 'Culture' ? rawCategory : 'Social & Community';
}

// Exclude dry B2B/corporate/regulatory sessions, purely online webinars, toddler-only visits, and cross-border foreign cities
const EXCLUDE_NON_SOCIAL_RE =
  /paperjam|\bpme\b|\bsme\b|\bb2b\b|finance|banking|insurance|wealth tech|\btax\b|legal|audit|ilnas|standardization|legislation|webinar|chamber of commerce|market access|committee meeting|defence|defense|house of entrepreneurship|symposium|summit|forum économique|maison relais|kleeschen|saint[- ]nicolas|saint nicholas|nikolaus|verkaufsoffen|\b(germany|france|belgium|deutschland|belgique|trier|metz|thionville|arlon|nancy|saarbrücken|saarbrucken|saarlouis|homburg|sarreguemines|traben|bernkastel|bitburg|bastogne|longwy)\b/i;

const FOREIGN_HOST_RE = /\.(de|fr|be)$/i;

async function fetchWithTimeout(url, options = {}, ms = 7000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, {
      ...options,
      signal: ctrl.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; alex.lu-bot/2.0; +https://alex.lu)',
        ...(options.headers || {})
      }
    });
  } finally {
    clearTimeout(t);
  }
}

function extractMeta(html, key) {
  const rx1 = new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]+content=["']([^"']+)["']`, 'i');
  const rx2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${key}["']`, 'i');
  return decodeHtml(html.match(rx1)?.[1] || html.match(rx2)?.[1] || '');
}

function findEventJsonLd(node) {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const f = findEventJsonLd(item);
      if (f) return f;
    }
    return null;
  }
  const types = Array.isArray(node['@type']) ? node['@type'] : [node['@type']];
  if (types.some((t) => typeof t === 'string' && /event/i.test(t))) return node;
  if (node['@graph']) return findEventJsonLd(node['@graph']);
  return null;
}

async function scrapePageMetadata(url) {
  if (!url) return {};
  try {
    const res = await fetchWithTimeout(url, {}, 6500);
    if (!res.ok) return {};
    const html = await res.text();
    const ogImage = extractMeta(html, 'og:image');
    const ogDesc = extractMeta(html, 'og:description') || extractMeta(html, 'description');

    let ldEvent = null;
    const ldMatches = html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
    for (const m of ldMatches) {
      try {
        const parsed = JSON.parse(m[1].trim());
        ldEvent = findEventJsonLd(parsed);
        if (ldEvent) break;
      } catch {
        // skip invalid json-ld
      }
    }

    let img = ogImage;
    if (!img && ldEvent?.image) {
      const i0 = Array.isArray(ldEvent.image) ? ldEvent.image[0] : ldEvent.image;
      img = typeof i0 === 'string' ? i0 : i0?.url || '';
    }
    if (img) {
      try {
        img = new URL(img, url).toString();
      } catch {
        // keep as is
      }
    }

    return {
      imageUrl: img || '',
      description: decodeHtml(ldEvent?.description || ogDesc || '').slice(0, 340),
      startDate: ldEvent?.startDate || '',
      locationName: typeof ldEvent?.location === 'string'
        ? ldEvent.location
        : ldEvent?.location?.name || ''
    };
  } catch {
    return {};
  }
}

/**
 * Mirror external flyer image into Firebase Cloud Storage (`flyers/{id}.ext`)
 * so alex.lu never depends on hotlinking external venue servers.
 */
async function mirrorFlyerToStorage(imageUrl, docId) {
  if (!imageUrl || !/^https?:\/\//i.test(imageUrl)) return '';
  try {
    const res = await fetchWithTimeout(imageUrl, {}, 8000);
    if (!res.ok) return '';
    const contentType = res.headers.get('content-type') || 'image/jpeg';
    if (!contentType.startsWith('image/')) return '';
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 3000 || buf.length > 6 * 1024 * 1024) return '';

    const ext = contentType.includes('png') ? 'png' : contentType.includes('webp') ? 'webp' : 'jpg';
    const path = `flyers/${docId}.${ext}`;
    const token = crypto.randomUUID();
    const file = bucket.file(path);
    await file.save(buf, {
      metadata: {
        contentType,
        cacheControl: 'public, max-age=31536000, immutable',
        metadata: { firebaseStorageDownloadTokens: token }
      }
    });
    return `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(path)}?alt=media&token=${token}`;
  } catch (e) {
    console.warn('Flyer mirror failed for', imageUrl, e.message);
    return '';
  }
}

// ============================================================================
// SOURCE ADAPTER 1: ROCKHAL (Official WP REST API + Event JSON-LD)
// ============================================================================
async function fetchRockhalEvents() {
  const out = [];
  try {
    const res = await fetchWithTimeout('https://rockhal.lu/wp-json/wp/v2/show?per_page=18', {}, 9000);
    if (!res.ok) return out;
    const shows = await res.json();
    if (!Array.isArray(shows)) return out;

    const nowMs = Date.now() - 86_400_000;
    const maxMs = Date.now() + 180 * 86_400_000;

    // Fetch show pages in small parallel chunks of 6 for exact startDate + description
    for (let i = 0; i < shows.length; i += 6) {
      const chunk = shows.slice(i, i + 6);
      const metas = await Promise.all(chunk.map((s) => scrapePageMetadata(s.link)));
      chunk.forEach((s, idx) => {
        const meta = metas[idx] || {};
        const title = decodeHtml(s.title?.rendered || '');
        if (!title) return;
        const startRaw = meta.startDate || '';
        const d = startRaw ? new Date(startRaw) : null;
        if (!d || Number.isNaN(d.getTime())) return;
        if (d.getTime() < nowMs || d.getTime() > maxMs) return;

        const img = s.yoast_head_json?.og_image?.[0]?.url || meta.imageUrl || '';
        out.push({
          title: title.slice(0, 80),
          where: 'Rockhal, Esch-Belval',
          locationName: 'Rockhal',
          address: "5 Avenue du Rock'n'Roll, Esch-Belval",
          startDate: d,
          description: meta.description || decodeHtml(s.yoast_head_json?.description || `Live Concert an der Rockhal zu Esch-Belval.`).slice(0, 340),
          music: 'Live @ Rockhal',
          imageUrl: img,
          sourceUrl: s.link,
          sourceName: 'rockhal.lu',
          categoryId: 1
        });
      });
    }
  } catch (e) {
    console.warn('Rockhal adapter error:', e.message);
  }
  return out;
}

// ============================================================================
// SOURCE ADAPTER 2: SITRAKA / DATA.PUBLIC.LU OPEN DATA (All Luxembourg Social, Culture, Sport & Community Events)
// ============================================================================
async function fetchSitrakaLuxembourgEvents() {
  const out = [];
  try {
    const res = await fetchWithTimeout('https://sitraka.lu/events-open.json', {}, 9000);
    if (!res.ok) return out;
    const raw = await res.json();
    const list = Array.isArray(raw) ? raw : raw.events || [];

    const nowMs = Date.now() - 86_400_000;
    const maxMs = Date.now() + 60 * 86_400_000;

    const candidates = list
      .filter((e) => {
        const cat = String(e.category || '').trim();
        // Skip purely corporate/B2B categories unless they look explicitly social (e.g. afterwork/meetup)
        const locStr = String(e.location || '').trim();
        if (!locStr || /^online$/i.test(locStr)) return false;
        const text = `${e.title || ''} ${locStr} ${e.detail || ''}`;
        if (EXCLUDE_NON_SOCIAL_RE.test(text)) return false;
        if ((cat === 'Finance' || cat === 'Startup' || cat === 'Tech') && !/afterwork|social|festival|music|party|sport|run|yoga|pilates|community/i.test(text)) {
          return false;
        }
        if (cat === 'Networking' && !/afterwork|social|drinks|meetup|community|singles/i.test(text)) {
          return false;
        }
        if (e.url) {
          try {
            const host = new URL(e.url).hostname;
            if (FOREIGN_HOST_RE.test(host)) return false;
          } catch {
            // ignore
          }
        }
        const d = new Date(e.date);
        if (Number.isNaN(d.getTime())) return false;
        return d.getTime() >= nowMs && d.getTime() <= maxMs;
      })
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      .slice(0, 48);

    // Enrich with real og:image & description from each event page in batches of 6
    for (let i = 0; i < candidates.length; i += 6) {
      const chunk = candidates.slice(i, i + 6);
      const metas = await Promise.all(chunk.map((c) => scrapePageMetadata(c.url)));
      chunk.forEach((c, idx) => {
        const meta = metas[idx] || {};
        const d = new Date(c.date);
        const locFull = decodeHtml(c.location || meta.locationName || 'Lëtzebuerg');
        const locShort = locFull.split(',')[0].trim().slice(0, 48) || 'Lëtzebuerg';
        const title = decodeHtml(c.title || '').slice(0, 80);
        if (!title) return;
        let sourceName = 'data.public.lu';
        try {
          if (c.url) sourceName = new URL(c.url).hostname.replace(/^www\./, '');
        } catch {
          // ignore
        }

        out.push({
          title,
          where: locFull.slice(0, 72),
          locationName: locShort,
          address: locFull.slice(0, 90),
          startDate: d,
          description: (meta.description || decodeHtml(c.detail || '') || `${title} @ ${locShort}`).slice(0, 340),
          music: inferSocialTag(`${title} ${locFull}`, c.category || ''),
          imageUrl: meta.imageUrl || '',
          sourceUrl: c.url || '',
          sourceName,
          categoryId: inferCategoryId(`${title} ${locFull}`, c.category || '')
        });
      });
    }
  } catch (e) {
    console.warn('Sitraka adapter error:', e.message);
  }
  return out;
}

// ============================================================================
// SOURCE ADAPTER 3: OFFICIAL ECHO.LU API (Active when ECHO_API_KEY env is set)
// ============================================================================
async function fetchEchoEvents() {
  const apiKey = process.env.ECHO_API_KEY;
  if (!apiKey) return [];
  const out = [];
  try {
    const res = await fetchWithTimeout('https://api.echo.lu/v1/experiences?limit=30', {
      headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' }
    });
    if (!res.ok) return out;
    const json = await res.json();
    const items = Array.isArray(json.data || json) ? json.data || json : [];
    for (const item of items) {
      const title = decodeHtml(item.title || item.name || '');
      const d = new Date(item.startDate || item.date);
      if (!title || Number.isNaN(d.getTime())) continue;
      out.push({
        title: title.slice(0, 80),
        where: decodeHtml(item.venue?.name || 'Lëtzebuerg').slice(0, 72),
        locationName: decodeHtml(item.venue?.name || 'Lëtzebuerg').slice(0, 48),
        address: decodeHtml(item.venue?.address || 'Lëtzebuerg').slice(0, 90),
        startDate: d,
        description: decodeHtml(item.description || '').slice(0, 340),
        music: item.category?.name || '',
        imageUrl: item.image?.url || item.coverUrl || '',
        sourceUrl: item.url || 'https://www.echo.lu',
        sourceName: 'echo.lu',
        categoryId: inferCategoryId(`${title} ${item.category?.name || ''}`)
      });
    }
  } catch (e) {
    console.warn('ECHO API adapter error:', e.message);
  }
  return out;
}

// ============================================================================
// CORE SYNC PIPELINE (Deduplicate -> Mirror Flyers -> Upsert Agenda + Galleries)
// ============================================================================
async function seedCanonicalVenues() {
  const batch = db.batch();
  for (const v of LUXEMBOURG_VENUES) {
    batch.set(
      db.collection('locations').doc(v.id),
      {
        name: v.name,
        nameLower: v.name.toLowerCase(),
        categoryId: v.categoryId,
        address: v.address
      },
      { merge: true }
    );
  }
  await batch.commit();
  return LUXEMBOURG_VENUES.length;
}

async function runLuxembourgSync() {
  const venuesSeeded = await seedCanonicalVenues();
  const [rockhal, sitraka, echo] = await Promise.all([
    fetchRockhalEvents(),
    fetchSitrakaLuxembourgEvents(),
    fetchEchoEvents()
  ]);

  const combined = [...rockhal, ...sitraka, ...echo];

  // Deduplicate by (dateKey + normalized venue or normalized title) — prefer entries with real flyers!
  const deduped = new Map();
  for (const ev of combined) {
    const dk = ev.startDate.toISOString().slice(0, 10);
    const key = `${dk}_${slugify(ev.title).slice(0, 26)}`;
    const prev = deduped.get(key);
    if (!prev || (!prev.imageUrl && ev.imageUrl)) {
      deduped.set(key, ev);
    }
  }

  // Sort chronologically and keep up to 36 real upcoming Luxembourg social/community events with genuine flyers
  const sorted = Array.from(deduped.values())
    .filter((ev) => Boolean(ev.imageUrl))
    .sort((a, b) => a.startDate.getTime() - b.startDate.getTime())
    .slice(0, 36);

  const now = Timestamp.now();
  const cRef = db.collection('counters').doc('global');
  const cSnap = await cRef.get();
  let picSeq = cSnap.exists ? cSnap.data().pictureSeq || 0 : 0;

  let syncedCount = 0;
  let mirroredFlyers = 0;
  const summary = [];

  for (let i = 0; i < sorted.length; i++) {
    const ev = sorted[i];
    const dateKey = ev.startDate.toISOString().slice(0, 10);
    const idBase = `${dateKey}_${slugify(ev.title).slice(0, 32)}`;
    const agendaId = `ag_${idBase}`;
    const eventId = `ev_${idBase}`;
    const canonicalVenue = resolveCanonicalVenue(ev.locationName, ev.where, ev.categoryId);
    const locId = canonicalVenue.id;
    const locName = canonicalVenue.name;
    const locCategoryId = canonicalVenue.matched ? canonicalVenue.categoryId : ev.categoryId;
    const locAddress = canonicalVenue.address || ev.address;

    // Skip re-mirroring if agenda doc already has a Firebase Storage flyer
    const existingAg = await db.collection('agenda').doc(agendaId).get();
    let flyerUrl = existingAg.exists ? existingAg.data().flyerUrl || '' : '';

    if (!flyerUrl || !flyerUrl.includes('firebasestorage.googleapis.com')) {
      const mirrored = await mirrorFlyerToStorage(ev.imageUrl, agendaId);
      if (mirrored) {
        flyerUrl = mirrored;
        mirroredFlyers += 1;
      } else {
        flyerUrl = ev.imageUrl;
      }
    }

    // 1. Ensure canonical venue exists in locations
    await db.collection('locations').doc(locId).set(
      {
        name: locName,
        nameLower: locName.toLowerCase(),
        categoryId: locCategoryId,
        address: locAddress
      },
      { merge: true }
    );

    // 2. Upsert open photo gallery in events/{eventId}
    //    Keep the mirrored flyer strictly as the event's avatar/cover (thumbUrl) — NEVER as a gallery picture!
    const existingEv = await db.collection('events').doc(eventId).get();
    const startTs = Timestamp.fromDate(ev.startDate);
    if (!existingEv.exists) {
      await db.collection('events').doc(eventId).set({
        name: ev.title.slice(0, 60),
        title: `${ev.title.slice(0, 56)} @ ${locName.slice(0, 32)}`,
        locationId: locId,
        locationName: locName,
        categoryId: locCategoryId,
        eventDate: startTs,
        dateKey,
        thumbUrl: flyerUrl,
        pictureCount: 0,
        contributorCount: 0,
        contributors: [],
        creatorUid: null,
        viewsTotal: 0,
        sourceUrl: ev.sourceUrl,
        sourceName: ev.sourceName,
        createdAt: now
      });
    } else if (!existingEv.data().pictureCount && flyerUrl && existingEv.data().thumbUrl !== flyerUrl) {
      await db.collection('events').doc(eventId).update({ thumbUrl: flyerUrl });
    }

    // 3. Upsert chronological Agenda item in agenda/{agendaId}
    const safeTitle = String(ev.title || 'Event').slice(0, 160);
    const safeWhere = String(ev.where || 'Lëtzebuerg').slice(0, 160);
    const safeMusic = String(ev.music || '').slice(0, 240);
    const safeDesc = String(ev.description || '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/\S*\.(?:pdf|jpe?g|png|webp|html?)["']?\s*(?:title|href|target|rel|class)=["'][^"']*["']?/gi, ' ')
      .replace(/\b(?:href|title|target|rel|class|style)=["'][^"']*["']?/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 900);

    if (!existingAg.exists) {
      await db.collection('agenda').doc(agendaId).set({
        title: safeTitle,
        where: safeWhere,
        music: safeMusic,
        description: safeDesc,
        entryPrice: 0,
        startAt: startTs,
        dateKey,
        flyerUrl,
        linkedEventId: eventId,
        sourceUrl: ev.sourceUrl,
        sourceName: ev.sourceName,
        attendeeCount: 0,
        singlesCount: 0,
        attendeePreview: [],
        createdAt: now
      });
    } else {
      await db.collection('agenda').doc(agendaId).update({
        title: safeTitle,
        where: safeWhere,
        description: safeDesc,
        flyerUrl
      });
    }

    syncedCount += 1;
    summary.push({ title: ev.title, dateKey, where: ev.locationName, source: ev.sourceName, mirrored: flyerUrl.includes('firebasestorage') });
  }

  const [evCountSnap, picCountSnap] = await Promise.all([
    db.collection('events').count().get(),
    db.collection('pictures').where('hidden', '==', false).count().get()
  ]);

  await cRef.set(
    {
      pictureSeq: picSeq,
      totalEvents: evCountSnap.data().count,
      totalPictures: picCountSnap.data().count
    },
    { merge: true }
  );

  return { venuesSeeded, syncedCount, mirroredFlyers, sources: { rockhal: rockhal.length, sitraka: sitraka.length, echo: echo.length }, events: summary };
}

// ============================================================================
// EXPORTED CLOUD FUNCTIONS v2
// ============================================================================

/** Hourly Sliding-Window Popularity Reconciliation (3d / 7d / 14d) */
export const rollupSlidingWindows = onSchedule(
  { schedule: 'every 2 hours', timeZone: 'Europe/Luxembourg' },
  async () => {
    const since14 = dayKey(-13);
    const since7 = dayKey(-6);
    const since3 = dayKey(-2);

    for (const targetType of ['picture', 'user']) {
      const snap = await db
        .collection('viewBuckets')
        .where('targetType', '==', targetType)
        .where('dateKey', '>=', since14)
        .get();

      const totals = new Map();
      snap.forEach((docSnap) => {
        const b = docSnap.data();
        const cur = totals.get(b.targetId) || { v3: 0, v7: 0, v14: 0 };
        const n = Number(b.views || 0);
        cur.v14 += n;
        if (b.dateKey >= since7) cur.v7 += n;
        if (b.dateKey >= since3) cur.v3 += n;
        totals.set(b.targetId, cur);
      });

      const parentCol = targetType === 'picture' ? 'pictures' : 'users';
      const batch = db.batch();
      let ops = 0;

      for (const [id, counts] of totals.entries()) {
        batch.update(db.collection(parentCol).doc(id), {
          views3d: counts.v3,
          views7d: counts.v7,
          views14d: counts.v14
        });
        ops += 1;
        if (ops >= 400) {
          await batch.commit();
          ops = 0;
        }
      }
      if (ops > 0) await batch.commit();
    }
  }
);

/** Automated Daily Luxembourg Nightlife Event & Flyer Ingestion Cron (06:00 LU) */
export const syncLuxembourgEvents = onSchedule(
  { schedule: '0 6 * * *', timeZone: 'Europe/Luxembourg' },
  async () => {
    const res = await runLuxembourgSync();
    console.log('Daily Luxembourg event sync complete:', JSON.stringify(res));
  }
);

function extractInitials(displayName = '') {
  const parts = String(displayName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'A';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

/**
 * Rebuild zero-PII public roster in `counters/waitlist` ({ count, balls: [{ id, initials, avatarUrl }] })
 * Capped to latest 120 balls for 60fps smooth bouncing animation; zero emails/full names exposed.
 */
async function syncWaitlistPublicCounter() {
  const [countSnap, recentSnap] = await Promise.all([
    db.collection('waitlist').count().get(),
    db.collection('waitlist').orderBy('createdAt', 'desc').limit(120).get()
  ]);
  const balls = recentSnap.docs.map((d) => {
    const w = d.data();
    return {
      id: w.refCode || d.id.slice(0, 8),
      initials: extractInitials(w.displayName),
      avatarUrl: typeof w.avatarUrl === 'string' && w.avatarUrl.startsWith('https://') ? w.avatarUrl : ''
    };
  });
  const total = countSnap.data().count;
  await db
    .collection('counters')
    .doc('waitlist')
    .set({ count: total, balls, updatedAt: Timestamp.now() }, { merge: true });
  return { count: total, balls };
}

/**
 * Public Pre-Launch Waiting List Signup (Admin SDK only writes -> zero PII exposure in Firestore):
 * - Validates email, displayName, gender, age, isSingle, mandatory Terms acceptance, and optional avatar WebP
 * - Deduplicates by normalized email hash (returns existing position & referral code)
 * - Atomically increments `counters/waitlist.count`
 * - Credits referrer (`referrals + 1`) when `ref` code matches an existing waitlist member
 */
export const joinWaitlist = onRequest({ cors: true, secrets: [brevoSmtpKey] }, async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  // Support navigator.sendBeacon (text/plain JSON string) as well as application/json
  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }
  body = body && typeof body === 'object' ? body : {};

  const action = String(body.action || '').trim();
  const rawClaimToken = String(body.claimToken || '').trim().toLowerCase().replace(/[^a-f0-9]/g, '').slice(0, 32);
  const lang = ['lu', 'fr', 'de', 'en'].includes(body.lang) ? body.lang : 'lu';
  const rawOrigin = String(body.origin || '').trim();
  const safeOrigin = /^https:\/\/(www\.|dev\.)?alex\.lu$|^https:\/\/alex-lu-(prod|dev)\.web\.app$/.test(rawOrigin)
    ? rawOrigin
    : projectId === 'alex-lu-dev'
    ? 'https://dev.alex.lu'
    : 'https://alex.lu';

  async function sendWelcomeOnce(docRef) {
    let payload = null;
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(docRef);
      if (!snap.exists) return;
      const d = snap.data();
      if (d.welcomeEmailSent) return;
      const nextClaimToken = d.claimToken || crypto.randomBytes(12).toString('hex');
      tx.update(docRef, {
        welcomeEmailSent: true,
        welcomeEmailSentAt: Timestamp.now(),
        claimToken: nextClaimToken
      });
      payload = {
        to: d.email,
        displayName: d.displayName || '',
        position: d.position || 1,
        refCode: d.refCode || '',
        claimToken: nextClaimToken,
        profileCompleted: Boolean(d.profileCompleted),
        lang: ['lu', 'fr', 'de', 'en'].includes(d.lang) ? d.lang : lang,
        origin: d.origin || safeOrigin
      };
    });
    if (!payload?.to) return false;
    try {
      const smtpKey = brevoSmtpKey.value();
      if (smtpKey) {
        await sendWaitlistWelcomeEmail({ ...payload, smtpKey });
        return true;
      }
    } catch (mailErr) {
      console.warn('Waitlist confirmation email skipped:', mailErr.message);
    }
    return false;
  }

  // Action: `lookupClaim` — resolves a ?claim=<token> deep-link from the confirmation email (zero PII exposed)
  if (action === 'lookupClaim') {
    if (!rawClaimToken || rawClaimToken.length < 16) {
      res.status(400).json({ error: 'Invalid claim link.' });
      return;
    }
    const snap = await db.collection('waitlist').where('claimToken', '==', rawClaimToken).limit(1).get();
    if (snap.empty) {
      res.status(404).json({ error: 'Claim link not found.' });
      return;
    }
    const d = snap.docs[0].data();
    const isComplete = Boolean(
      d.displayName &&
        String(d.displayName).trim().length >= 2 &&
        (d.gender === 'm' || d.gender === 'f') &&
        Number(d.age) >= 18
    );
    res.json({
      ok: true,
      position: d.position || 1,
      refCode: d.refCode || '',
      referrals: d.referrals || 0,
      displayName: d.displayName || '',
      avatarUrl: d.avatarUrl || '',
      claimToken: d.claimToken,
      profileCompleted: isComplete
    });
    return;
  }

  // Action: `sendWelcome` — triggered when the user skips Step 2 or leaves the page without completing it
  if (action === 'sendWelcome') {
    let targetRef = null;
    if (rawClaimToken && rawClaimToken.length >= 16) {
      const snap = await db.collection('waitlist').where('claimToken', '==', rawClaimToken).limit(1).get();
      if (!snap.empty) targetRef = snap.docs[0].ref;
    } else if (body.email) {
      const cleanEmail = String(body.email).trim().toLowerCase();
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        const eh = crypto.createHash('sha256').update(cleanEmail).digest('hex').slice(0, 28);
        targetRef = db.collection('waitlist').doc(eh);
      }
    }
    if (!targetRef) {
      res.status(400).json({ error: 'Missing waitlist reference.' });
      return;
    }
    const sent = await sendWelcomeOnce(targetRef);
    res.json({ ok: true, sent });
    return;
  }

  let rawEmail = String(body.email || '').trim().toLowerCase();
  const quickJoin = body.quickJoin === true;
  const displayName = String(body.displayName || '').trim().slice(0, 60);
  const gender = String(body.gender || '').trim();
  const rawAge = body.age;
  const age = rawAge !== undefined && rawAge !== null && rawAge !== '' ? parseInt(rawAge, 10) : NaN;
  const isSingle = typeof body.isSingle === 'boolean' ? body.isSingle : null;
  const acceptedTerms = body.acceptedTerms === true;
  const avatarDataUrl = typeof body.avatarDataUrl === 'string' ? body.avatarDataUrl : '';
  const rawRef = String(body.ref || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 16);

  // Allow Step 2 completion via claimToken (from email deep-link) without needing email in client state
  let claimEntrySnap = null;
  if (!rawEmail && rawClaimToken && rawClaimToken.length >= 16) {
    const snap = await db.collection('waitlist').where('claimToken', '==', rawClaimToken).limit(1).get();
    if (!snap.empty) {
      claimEntrySnap = snap.docs[0];
      rawEmail = String(claimEntrySnap.data().email || '').trim().toLowerCase();
    }
  }

  if (!rawEmail || rawEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
    res.status(400).json({ error: 'Gëff eng gülteg Email-Adress an.' });
    return;
  }
  if (!acceptedTerms) {
    res.status(400).json({ error: "Akzeptéier w.e.g. d'Terms, Disclaimer & Dateschutz." });
    return;
  }
  if (!quickJoin) {
    if (displayName.length < 2) {
      res.status(400).json({ error: 'Gëff däin Numm un (min. 2 Buschtawen).' });
      return;
    }
    if (gender !== 'm' && gender !== 'f') {
      res.status(400).json({ error: 'Wielt däi Geschlecht aus.' });
      return;
    }
    if (Number.isNaN(age) || age < 18 || age > 75) {
      res.status(400).json({ error: 'Gëff e gültegen Alter un (18–75).' });
      return;
    }
  }

  const emailHash = crypto.createHash('sha256').update(rawEmail).digest('hex').slice(0, 28);
  const entryRef = claimEntrySnap ? claimEntrySnap.ref : db.collection('waitlist').doc(emailHash);
  const counterRef = db.collection('counters').doc('waitlist');

  // Optional 400x400 WebP/JPEG avatar upload to Cloud Storage (`waitlist-avatars/{emailHash}.webp`)
  let avatarUrl = '';
  const dataMatch = avatarDataUrl.match(/^data:image\/(webp|jpeg|png);base64,([A-Za-z0-9+/=]+)$/);
  if (dataMatch) {
    try {
      const mimeExt = dataMatch[1] === 'jpeg' ? 'jpg' : dataMatch[1];
      const buf = Buffer.from(dataMatch[2], 'base64');
      if (buf.length > 0 && buf.length <= 600 * 1024) {
        const path = `waitlist-avatars/${emailHash}.${mimeExt}`;
        const token = crypto.randomUUID();
        await bucket.file(path).save(buf, {
          metadata: {
            contentType: `image/${dataMatch[1]}`,
            cacheControl: 'public, max-age=31536000',
            metadata: { firebaseStorageDownloadTokens: token }
          }
        });
        avatarUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(path)}?alt=media&token=${token}`;
      }
    } catch (e) {
      console.warn('Waitlist avatar upload skipped:', e.message);
    }
  }

  // Check if already signed up (return existing ticket without inflating count; refresh profile details on Step 2)
  const existing = claimEntrySnap || (await entryRef.get());
  if (existing.exists) {
    const d = existing.data();
    const ensuredClaimToken = d.claimToken || crypto.randomBytes(12).toString('hex');
    const alreadyComplete = Boolean(
      d.displayName &&
        String(d.displayName).trim().length >= 2 &&
        (d.gender === 'm' || d.gender === 'f') &&
        Number(d.age) >= 18
    );

    if (quickJoin) {
      if (!d.claimToken) {
        await entryRef.update({ claimToken: ensuredClaimToken }).catch(() => {});
      }
      const cSnap = await counterRef.get();
      res.json({
        ok: true,
        alreadyJoined: true,
        position: d.position || 1,
        refCode: d.refCode,
        referrals: d.referrals || 0,
        displayName: d.displayName || '',
        avatarUrl: d.avatarUrl || '',
        claimToken: ensuredClaimToken,
        profileCompleted: alreadyComplete,
        totalCount: cSnap?.exists ? cSnap.data().count || 1 : 1
      });
      return;
    }

    const patch = {
      displayName,
      gender,
      age,
      isSingle: Boolean(isSingle),
      profileCompleted: true,
      claimToken: ensuredClaimToken,
      lang,
      origin: safeOrigin,
      acceptedTerms: true,
      acceptedTermsAt: Timestamp.now()
    };
    if (avatarUrl) patch.avatarUrl = avatarUrl;
    await entryRef.update(patch);
    const synced = await syncWaitlistPublicCounter().catch(() => null);
    // Send personalized welcome email now that profile is saved (strictly once-only)
    await sendWelcomeOnce(entryRef);
    const cSnap = synced ? null : await counterRef.get();
    res.json({
      ok: true,
      alreadyJoined: true,
      position: d.position || 1,
      refCode: d.refCode,
      referrals: d.referrals || 0,
      displayName,
      avatarUrl: avatarUrl || d.avatarUrl || '',
      claimToken: ensuredClaimToken,
      profileCompleted: true,
      totalCount: synced ? synced.count : cSnap?.exists ? cSnap.data().count || 1 : 1
    });
    return;
  }

  const refCode = `ax${emailHash.slice(0, 6)}`;

  let referrerRef = null;
  if (rawRef && rawRef !== refCode) {
    const refSnap = await db.collection('waitlist').where('refCode', '==', rawRef).limit(1).get();
    if (!refSnap.empty) {
      referrerRef = refSnap.docs[0].ref;
    }
  }

  const result = await db.runTransaction(async (tx) => {
    const again = await tx.get(entryRef);
    const cSnap = await tx.get(counterRef);
    const currentCount = cSnap.exists ? Number(cSnap.data().count || 0) : 0;

    if (again.exists) {
      const d = again.data();
      return {
        alreadyJoined: true,
        position: d.position || currentCount || 1,
        refCode: d.refCode,
        referrals: d.referrals || 0,
        displayName: d.displayName || displayName,
        avatarUrl: d.avatarUrl || avatarUrl || '',
        totalCount: currentCount
      };
    }

    const nextCount = currentCount + 1;
    const isComplete = !quickJoin && displayName.length >= 2 && (gender === 'm' || gender === 'f') && !Number.isNaN(age);
    const claimToken = crypto.randomBytes(12).toString('hex');
    tx.set(entryRef, {
      email: rawEmail,
      displayName: isComplete ? displayName : '',
      gender: isComplete ? gender : '',
      age: isComplete ? age : null,
      isSingle: isComplete ? Boolean(isSingle) : null,
      avatarUrl: isComplete ? avatarUrl : '',
      profileCompleted: isComplete,
      claimToken,
      lang,
      origin: safeOrigin,
      welcomeEmailSent: false,
      acceptedTerms: true,
      acceptedTermsAt: Timestamp.now(),
      position: nextCount,
      refCode,
      referredBy: referrerRef ? rawRef : '',
      referrals: 0,
      createdAt: Timestamp.now()
    });
    tx.set(
      counterRef,
      {
        count: nextCount,
        updatedAt: Timestamp.now()
      },
      { merge: true }
    );
    if (referrerRef) {
      tx.update(referrerRef, {
        referrals: FieldValue.increment(1)
      });
    }
    return {
      alreadyJoined: false,
      position: nextCount,
      refCode,
      referrals: 0,
      displayName: isComplete ? displayName : '',
      avatarUrl: isComplete ? avatarUrl : '',
      claimToken,
      profileCompleted: isComplete,
      totalCount: nextCount
    };
  });

  // Refresh zero-PII bouncing balls roster in counters/waitlist
  await syncWaitlistPublicCounter().catch(() => {});

  // Only send the welcome email immediately if this was a full 1-shot signup (not quickJoin).
  // For quickJoin, the email is sent right after the user saves OR skips Step 2!
  if (!result.alreadyJoined && !quickJoin) {
    await sendWelcomeOnce(entryRef);
  }

  res.json({ ok: true, ...result });
});

/**
 * Branded alex.lu Magic Link Sign-In Email via Brevo SMTP (noreply@alex.lu)
 * Generates a genuine Firebase Auth email link and sends a clean alex.lu email with zero firebaseapp.com branding.
 */
const ALLOWED_MAGIC_ORIGINS = new Set([
  'https://alex.lu',
  'https://www.alex.lu',
  'https://dev.alex.lu',
  'https://alex-lu-prod.web.app',
  'https://alex-lu-dev.web.app',
  'http://localhost:5173'
]);

// Pre-launch safety lock (default false now that alex.lu is open for members-only registration).
// Set PRELAUNCH_LOGIN_LOCK=true in functions/.env.* if you ever need to re-lock login to staff/whitelist only.
const PRELAUNCH_LOGIN_LOCK = process.env.PRELAUNCH_LOGIN_LOCK === 'true';
const PRELAUNCH_LOCK_MSG = {
  lu: "Pre-Launch: De Member-Login ass momentan nëmme fir Admins & Moderatoren op. Schreif dech op d'Waardelëscht an!",
  fr: 'Pré-lancement : la connexion est réservée aux admins et modérateurs. Inscris-toi sur la liste d’attente !',
  de: 'Pre-Launch: Der Login ist aktuell nur für Admins & Moderatoren offen. Trag dich auf der Warteliste ein!',
  en: 'Pre-launch: Member login is currently limited to Admins & Moderators. Please join the waiting list!'
};

async function isPrelaunchStaffEmail(email) {
  const clean = String(email || '').trim().toLowerCase();
  if (!clean) return false;
  if (BOOTSTRAP_OWNER_EMAILS.has(clean)) return true;
  const docId = hashEmail(clean);
  const [staffSnap, wlSnap] = await Promise.all([
    db.collection('staffRoles').doc(docId).get().catch(() => null),
    db.collection('prelaunchWhitelist').doc(docId).get().catch(() => null)
  ]);
  if (staffSnap?.exists) {
    const role = staffSnap.data()?.role;
    if (role === 'owner' || role === 'admin' || role === 'moderator') return true;
  }
  if (wlSnap?.exists && wlSnap.data()?.whitelisted !== false) {
    return true;
  }
  return false;
}

export const sendMagicLinkEmail = onRequest({ cors: true, secrets: [brevoSmtpKey] }, async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const email = String(req.body?.email || '').trim().toLowerCase();
  const lang = ['lu', 'fr', 'de', 'en'].includes(req.body?.lang) ? req.body.lang : 'lu';
  const rawOrigin = String(req.body?.continueOrigin || '').trim().replace(/\/+$/, '');
  const defaultOrigin = projectId === 'alex-lu-dev' ? 'https://dev.alex.lu' : 'https://alex.lu';
  const origin = ALLOWED_MAGIC_ORIGINS.has(rawOrigin) ? rawOrigin : defaultOrigin;

  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Gëff eng gülteg Email-Adress an.' });
    return;
  }

  if (PRELAUNCH_LOGIN_LOCK && !(await isPrelaunchStaffEmail(email))) {
    res.status(403).json({ error: PRELAUNCH_LOCK_MSG[lang] || PRELAUNCH_LOCK_MSG.lu });
    return;
  }

  try {
    const encodedEmail = Buffer.from(email, 'utf8').toString('base64');
    // Use the project's always-allowlisted *.web.app origin for Firebase's internal generator
    // so custom domains (like dev.alex.lu) never fail with "Domain not allowlisted by project",
    // then rewrite the emailed link directly to the requested branded origin below.
    const internalContinueUrl = `https://${projectId}.web.app/auth/magic?e=${encodeURIComponent(encodedEmail)}`;
    const firebaseLink = await adminAuth.generateSignInWithEmailLink(email, {
      url: internalContinueUrl,
      handleCodeInApp: true
    });

    // Build direct branded alex.lu URL carrying Firebase's apiKey/oobCode/mode (no firebaseapp.com host in email!)
    let brandedLink = firebaseLink;
    try {
      const parsed = new URL(firebaseLink);
      const apiKey = parsed.searchParams.get('apiKey');
      const oobCode = parsed.searchParams.get('oobCode');
      const mode = parsed.searchParams.get('mode') || 'signIn';
      if (apiKey && oobCode) {
        const direct = new URL(`${origin}/auth/magic`);
        direct.searchParams.set('apiKey', apiKey);
        direct.searchParams.set('oobCode', oobCode);
        direct.searchParams.set('mode', mode);
        direct.searchParams.set('e', encodedEmail);
        brandedLink = direct.toString();
      }
    } catch {
      // keep firebaseLink fallback
    }

    // Generate a 6-digit single-use verification code alongside the Magic Link
    // so iOS/Android standalone PWA users can sign in seamlessly without leaving the app.
    const otpCode = String(crypto.randomInt(100000, 1000000));
    const otpSalt = crypto.randomBytes(16).toString('hex');
    const otpHash = crypto.createHash('sha256').update(`${email}:${otpCode}:${otpSalt}`).digest('hex');
    const nowMs = Date.now();
    await db.collection('emailOtps').doc(hashEmail(email)).set({
      email,
      hash: otpHash,
      salt: otpSalt,
      attempts: 0,
      createdAt: Timestamp.fromMillis(nowMs),
      expiresAt: Timestamp.fromMillis(nowMs + 10 * 60_000)
    });

    await sendMagicLinkBrevoEmail({
      to: email,
      signInLink: brandedLink,
      otpCode,
      lang,
      smtpKey: brevoSmtpKey.value()
    });

    res.json({ ok: true, email });
  } catch (err) {
    console.error('sendMagicLinkEmail error:', err);
    res.status(500).json({ error: err.message || 'Magic Link konnt net geschéckt ginn.' });
  }
});

const OTP_ERR_MSG = {
  invalid: {
    lu: 'De 6-stellegen Code ass falsch. Probéier w.e.g. nach eng Kéier.',
    fr: 'Le code à 6 chiffres est incorrect. Réessaie.',
    de: 'Der 6-stellige Code ist falsch. Bitte versuche es erneut.',
    en: 'That 6-digit code is incorrect. Please try again.'
  },
  expired: {
    lu: 'De Code ass ofgelaf. Frot w.e.g. en neie Code un.',
    fr: 'Ce code a expiré. Demande un nouveau code.',
    de: 'Dieser Code ist abgelaufen. Fordere bitte einen neuen Code an.',
    en: 'This code has expired. Please request a new one.'
  },
  tooMany: {
    lu: 'Ze vill falsch Versich. Frot w.e.g. en neie Code un.',
    fr: 'Trop de tentatives. Demande un nouveau code.',
    de: 'Zu viele Fehlversuche. Fordere bitte einen neuen Code an.',
    en: 'Too many incorrect attempts. Please request a new code.'
  }
};

/**
 * Verify 6-Digit Email OTP and mint a Firebase Auth Custom Token.
 * Allows iOS/Android standalone PWAs to complete passwordless login without bouncing out to Safari.
 */
export const verifyEmailOtp = onRequest({ cors: true }, async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const action = String(req.body?.action || '').trim();
  const lang = ['lu', 'fr', 'de', 'en'].includes(req.body?.lang) ? req.body.lang : 'lu';

  // Action: redeem a direct VIP waitlist invite link (`https://alex.lu/auth/invite?t=<token>`)
  if (action === 'redeemInvite') {
    const token = String(req.body?.inviteToken || '').trim().toLowerCase().replace(/[^a-f0-9]/g, '');
    if (token.length < 32 || token.length > 64) {
      res.status(400).json({ error: OTP_ERR_MSG.expired[lang] || OTP_ERR_MSG.expired.lu });
      return;
    }
    try {
      const tokRef = db.collection('prelaunchInviteTokens').doc(token);
      const tokSnap = await tokRef.get();
      if (!tokSnap.exists) {
        res.status(400).json({ error: OTP_ERR_MSG.expired[lang] || OTP_ERR_MSG.expired.lu });
        return;
      }
      const td = tokSnap.data() || {};
      const targetEmail = String(td.email || '').trim().toLowerCase();
      const expiresMs = td.expiresAt?.toMillis ? td.expiresAt.toMillis() : 0;
      const usedMs = td.usedAt?.toMillis ? td.usedAt.toMillis() : 0;
      if (!targetEmail || !expiresMs || Date.now() > expiresMs) {
        res.status(400).json({ error: OTP_ERR_MSG.expired[lang] || OTP_ERR_MSG.expired.lu });
        return;
      }
      // Allow a 5-minute grace window after first use (handles double-taps / browser handoffs), block replay after
      if (usedMs && Date.now() - usedMs > 5 * 60 * 1000) {
        res.status(400).json({ error: OTP_ERR_MSG.expired[lang] || OTP_ERR_MSG.expired.lu });
        return;
      }
      if (PRELAUNCH_LOGIN_LOCK && !(await isPrelaunchStaffEmail(targetEmail))) {
        res.status(403).json({ error: PRELAUNCH_LOCK_MSG[lang] || PRELAUNCH_LOCK_MSG.lu });
        return;
      }

      const emailLink = await adminAuth.generateSignInWithEmailLink(targetEmail, {
        url: `https://${projectId}.web.app/auth/magic`,
        handleCodeInApp: true
      });
      if (!usedMs) {
        await tokRef.update({ usedAt: Timestamp.now() }).catch(() => {});
      }
      res.json({ ok: true, emailLink, email: targetEmail });
      return;
    } catch (err) {
      console.error('redeemInvite error:', err);
      res.status(500).json({ error: err.message || 'Login konnt net ofgeschloss ginn.' });
      return;
    }
  }

  const email = String(req.body?.email || '').trim().toLowerCase();
  const code = String(req.body?.code || '').replace(/\D/g, '').slice(0, 6);

  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Gëff eng gülteg Email-Adress an.' });
    return;
  }
  if (code.length !== 6) {
    res.status(400).json({ error: OTP_ERR_MSG.invalid[lang] || OTP_ERR_MSG.invalid.lu });
    return;
  }
  if (PRELAUNCH_LOGIN_LOCK && !(await isPrelaunchStaffEmail(email))) {
    res.status(403).json({ error: PRELAUNCH_LOCK_MSG[lang] || PRELAUNCH_LOCK_MSG.lu });
    return;
  }

  const otpRef = db.collection('emailOtps').doc(hashEmail(email));
  try {
    const snap = await otpRef.get();
    if (!snap.exists) {
      res.status(400).json({ error: OTP_ERR_MSG.expired[lang] || OTP_ERR_MSG.expired.lu });
      return;
    }

    const data = snap.data();
    const expiresMs = data.expiresAt?.toMillis ? data.expiresAt.toMillis() : 0;
    if (!expiresMs || Date.now() > expiresMs) {
      await otpRef.delete().catch(() => {});
      res.status(400).json({ error: OTP_ERR_MSG.expired[lang] || OTP_ERR_MSG.expired.lu });
      return;
    }

    const attempts = Number(data.attempts || 0);
    if (attempts >= 6) {
      await otpRef.delete().catch(() => {});
      res.status(429).json({ error: OTP_ERR_MSG.tooMany[lang] || OTP_ERR_MSG.tooMany.lu });
      return;
    }

    const expectedHash = crypto
      .createHash('sha256')
      .update(`${email}:${code}:${String(data.salt || '')}`)
      .digest('hex');
    const aBuf = Buffer.from(expectedHash, 'hex');
    const bBuf = Buffer.from(String(data.hash || ''), 'hex');
    const valid = aBuf.length === bBuf.length && crypto.timingSafeEqual(aBuf, bBuf);

    if (!valid) {
      await otpRef.update({ attempts: attempts + 1 }).catch(() => {});
      res.status(400).json({ error: OTP_ERR_MSG.invalid[lang] || OTP_ERR_MSG.invalid.lu });
      return;
    }

    // Mint a native single-use Firebase email sign-in link (requires zero IAM signBlob permissions
    // and completes silently inside the iOS/Android PWA via signInWithEmailLink without opening Safari).
    const emailLink = await adminAuth.generateSignInWithEmailLink(email, {
      url: `https://${projectId}.web.app/auth/magic`,
      handleCodeInApp: true
    });

    // Single-use OTP: delete once the sign-in link has been minted
    await otpRef.delete().catch(() => {});

    res.json({ ok: true, emailLink, email });
  } catch (err) {
    console.error('verifyEmailOtp error:', err);
    res.status(500).json({ error: err.message || 'Login konnt net ofgeschloss ginn.' });
  }
});

// ============================================================================
// WEB PUSH NOTIFICATIONS (iOS 16.4+ Home Screen PWA & Android Chrome/Edge)
// ============================================================================
function getVapidConfig() {
  const publicKey = String(process.env.VAPID_PUBLIC_KEY || '').trim();
  const privateKey = String(vapidPrivateKey.value() || '').trim();
  if (!publicKey || !privateKey) return null;
  webpush.setVapidDetails('mailto:contact@alex.lu', publicKey, privateKey);
  return { publicKey, privateKey };
}

function hashPushEndpoint(endpoint) {
  return crypto.createHash('sha256').update(String(endpoint || '')).digest('hex').slice(0, 28);
}

async function deliverPushToUser(uid, payloadOrBuilder) {
  const vapid = getVapidConfig();
  if (!vapid) {
    console.warn('Web Push skipped: VAPID keys not configured.');
    return { sent: 0, pruned: 0 };
  }

  const subsSnap = await db.collection('users').doc(uid).collection('pushSubscriptions').get();
  if (subsSnap.empty) return { sent: 0, pruned: 0 };

  let sent = 0;
  let pruned = 0;

  await Promise.all(
    subsSnap.docs.map(async (subDoc) => {
      const s = subDoc.data();
      if (!s?.endpoint || !s?.keys?.p256dh || !s?.keys?.auth) return;
      const payload =
        typeof payloadOrBuilder === 'function' ? payloadOrBuilder(s.lang || 'lu') : payloadOrBuilder;
      const bodyStr = JSON.stringify(payload);
      try {
        await webpush.sendNotification(
          {
            endpoint: s.endpoint,
            keys: { p256dh: s.keys.p256dh, auth: s.keys.auth }
          },
          bodyStr,
          { TTL: 60 * 60 * 12 }
        );
        sent += 1;
      } catch (err) {
        const code = err?.statusCode || err?.status;
        if (code === 404 || code === 410) {
          await subDoc.ref.delete().catch(() => {});
          pruned += 1;
        } else {
          console.warn('Web Push delivery failed for', uid, code || err?.message);
        }
      }
    })
  );

  return { sent, pruned };
}

const PUSH_GIST_COPY = {
  en: {
    ams: 'You received a message from {{actor}}',
    vibe_pic: 'You received a reaction on a photo from {{actor}}',
    vibe_user: 'You received a reaction on your profile from {{actor}}',
    mutual_vibe: 'Mutual Vibe with {{actor}}! Say hi on alex.lu',
    guestbook: '{{actor}} signed your guestbook',
    tag: '{{actor}} tagged you in a photo',
    friend_req: '{{actor}} sent you a friend request',
    friend_accept: '{{actor}} accepted your friend request',
    fallback: 'New activity from {{actor}} on alex.lu',
    testTitle: 'alex.lu',
    testBody: 'Push notifications are active on this device.'
  },
  lu: {
    ams: 'Du hues eng Noricht vun {{actor}} kritt',
    vibe_pic: 'Du hues eng Reaktioun op eng Foto vun {{actor}} kritt',
    vibe_user: 'Du hues eng Reaktioun op däi Profil vun {{actor}} kritt',
    mutual_vibe: 'Mutual Vibe mat {{actor}}! Schéck eng AMS op alex.lu',
    guestbook: '{{actor}} huet an däi Guestbook geschriwwen',
    tag: '{{actor}} huet dech op enger Foto getaggt',
    friend_req: '{{actor}} huet dir eng Frëndschaftsufro geschéckt',
    friend_accept: '{{actor}} huet deng Frëndschaftsufro ugeholl',
    fallback: 'Nei Aktivitéit vun {{actor}} op alex.lu',
    testTitle: 'alex.lu',
    testBody: 'Push-Notifikatioune sinn op dësem Apparat aktiv.'
  },
  fr: {
    ams: 'Tu as reçu un message de {{actor}}',
    vibe_pic: 'Tu as reçu une réaction sur une photo de {{actor}}',
    vibe_user: 'Tu as reçu une réaction sur ton profil de {{actor}}',
    mutual_vibe: 'Mutual Vibe avec {{actor}} ! Envoie un AMS sur alex.lu',
    guestbook: '{{actor}} a écrit dans ton Guestbook',
    tag: '{{actor}} t’a tagué(e) sur une photo',
    friend_req: '{{actor}} t’a envoyé une demande d’ami',
    friend_accept: '{{actor}} a accepté ta demande d’ami',
    fallback: 'Nouvelle activité de {{actor}} sur alex.lu',
    testTitle: 'alex.lu',
    testBody: 'Les notifications push sont actives sur cet appareil.'
  },
  de: {
    ams: 'Du hast eine Nachricht von {{actor}} erhalten',
    vibe_pic: 'Du hast eine Reaktion auf ein Foto von {{actor}} erhalten',
    vibe_user: 'Du hast eine Reaktion auf dein Profil von {{actor}} erhalten',
    mutual_vibe: 'Mutual Vibe mit {{actor}}! Schreib eine AMS auf alex.lu',
    guestbook: '{{actor}} hat in dein Gästebuch geschrieben',
    tag: '{{actor}} hat dich auf einem Foto markiert',
    friend_req: '{{actor}} hat dir eine Freundschaftsanfrage geschickt',
    friend_accept: '{{actor}} hat deine Freundschaftsanfrage angenommen',
    fallback: 'Neue Aktivität von {{actor}} auf alex.lu',
    testTitle: 'alex.lu',
    testBody: 'Push-Benachrichtigungen sind auf diesem Gerät aktiv.'
  }
};

export const pushApi = onRequest({ cors: true, secrets: [vapidPrivateKey] }, async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const action = String(req.body?.action || '').trim();
  if (action === 'publicKey') {
    res.json({ ok: true, publicKey: String(process.env.VAPID_PUBLIC_KEY || '').trim() });
    return;
  }

  const authHeader = String(req.headers.authorization || '');
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!idToken) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(idToken);
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
    return;
  }

  const uid = decoded.uid;
  const subsCol = db.collection('users').doc(uid).collection('pushSubscriptions');

  try {
    if (action === 'subscribe') {
      const sub = req.body?.subscription || {};
      const endpoint = String(sub.endpoint || '').trim();
      const p256dh = String(sub.keys?.p256dh || '').trim();
      const authKey = String(sub.keys?.auth || '').trim();
      if (!endpoint || !/^https:\/\//i.test(endpoint) || endpoint.length > 1024 || !p256dh || !authKey) {
        res.status(400).json({ error: 'Invalid push subscription payload' });
        return;
      }

      const docId = hashPushEndpoint(endpoint);
      const lang = ['lu', 'fr', 'de', 'en'].includes(req.body?.lang) ? req.body.lang : 'en';
      await subsCol.doc(docId).set({
        endpoint,
        keys: { p256dh, auth: authKey },
        lang,
        platform: String(req.body?.platform || 'web').slice(0, 32),
        userAgent: String(req.headers['user-agent'] || '').slice(0, 220),
        updatedAt: Timestamp.now()
      });
      res.json({ ok: true, subscribed: true });
      return;
    }

    if (action === 'unsubscribe') {
      const endpoint = String(req.body?.endpoint || '').trim();
      if (endpoint) {
        await subsCol.doc(hashPushEndpoint(endpoint)).delete().catch(() => {});
      } else if (req.body?.all) {
        const allSnap = await subsCol.get();
        await Promise.all(allSnap.docs.map((d) => d.ref.delete().catch(() => {})));
      }
      res.json({ ok: true, subscribed: false });
      return;
    }

    if (action === 'status') {
      const cnt = await subsCol.count().get();
      res.json({ ok: true, count: cnt.data().count });
      return;
    }

    if (action === 'test') {
      const result = await deliverPushToUser(uid, (lang) => {
        const c = PUSH_GIST_COPY[lang] || PUSH_GIST_COPY.en;
        return {
          title: c.testTitle,
          body: c.testBody,
          url: '/settings',
          tag: 'alex-push-test',
          icon: '/icons/icon-192.png',
          badge: '/icons/badge-96.png',
          unreadCount: 1
        };
      });
      res.json({ ok: true, ...result });
      return;
    }

    res.status(400).json({ error: `Unknown push action: ${action}` });
  } catch (err) {
    console.error('pushApi error:', err);
    res.status(500).json({ error: err.message || 'Push API error' });
  }
});

/**
 * Automatically deliver lock-screen Web Push notifications whenever a new notification
 * document is created in users/{uid}/notifications/{notifId}.
 */
export const onUserNotificationCreated = onDocumentCreated(
  {
    document: 'users/{uid}/notifications/{notifId}',
    region: 'europe-west1',
    secrets: [vapidPrivateKey]
  },
  async (event) => {
    const uid = event.params.uid;
    const notifId = event.params.notifId;
    const notif = event.data?.data();
    if (!uid || !notif) return;

    let targetUrl = '/';
    if (notif.targetType === 'picture' && notif.targetId) {
      targetUrl = `/photo/${encodeURIComponent(notif.targetId)}`;
    } else if (notif.targetType === 'ams') {
      targetUrl = '/ams';
    } else if (notif.targetType === 'user' && notif.targetId) {
      targetUrl = `/u/${encodeURIComponent(notif.targetId)}`;
    }

    const unreadSnap = await db
      .collection('users')
      .doc(uid)
      .collection('notifications')
      .where('read', '==', false)
      .count()
      .get()
      .catch(() => null);
    const unreadCount = unreadSnap ? unreadSnap.data().count : 1;

    const actorLabel = notif.actorName ? `@${notif.actorName}` : 'someone';

    await deliverPushToUser(uid, (lang) => {
      const c = PUSH_GIST_COPY[lang] || PUSH_GIST_COPY.en;
      const template = c[notif.type] || c.fallback;
      const body = template.replaceAll('{{actor}}', actorLabel);
      return {
        title: 'alex.lu',
        body,
        url: targetUrl,
        tag: `alex-${notif.type || 'notif'}-${notif.targetId || notifId}`,
        icon: '/icons/icon-192.png',
        badge: '/icons/badge-96.png',
        unreadCount
      };
    });
  }
);

/**
 * Shared GDPR / Moderation Full Account Purge Helper
 */
async function purgeUserAccount(uid, knownEmail = '') {
  let email = String(knownEmail || '').trim().toLowerCase();
  if (!email) {
    const privSnap = await db.collection('userPrivate').doc(uid).get().catch(() => null);
    if (privSnap?.exists && privSnap.data()?.email) {
      email = String(privSnap.data().email).trim().toLowerCase();
    } else {
      const authRec = await adminAuth.getUser(uid).catch(() => null);
      if (authRec?.email) email = String(authRec.email).trim().toLowerCase();
    }
  }

  // 1. Read user doc to free username reservation + clean Agenda RSVPs
  const userRef = db.collection('users').doc(uid);
  const userSnap = await userRef.get();
  const userData = userSnap.exists ? userSnap.data() : null;

  if (userData?.usernameLower) {
    await db.collection('usernames').doc(userData.usernameLower).delete().catch(() => {});
  }

  for (const agId of userData?.goingEventIds || []) {
    const agRef = db.collection('agenda').doc(agId);
    await agRef.collection('going').doc(uid).delete().catch(() => {});
    const agSnap = await agRef.get().catch(() => null);
    if (agSnap?.exists) {
      const ag = agSnap.data();
      const nextPreview = (ag.attendeePreview || []).filter((a) => a.uid !== uid);
      await agRef
        .update({
          attendeeCount: Math.max(0, (ag.attendeeCount || 1) - 1),
          singlesCount: Math.max(0, (ag.singlesCount || 0) - (userData.isSingle ? 1 : 0)),
          attendeePreview: nextPreview
        })
        .catch(() => {});
    }
  }

  // 2. Delete user doc + all subcollections (notifications, guestbook, props, fans, album) + userPrivate
  if (userSnap.exists) {
    await db.recursiveDelete(userRef);
  }
  await db.collection('userPrivate').doc(uid).delete().catch(() => {});
  await db.collection('amsEmailQueue').doc(uid).delete().catch(() => {});

  // 3. Delete friendships involving uid
  const frSnap = await db.collection('friendships').where('users', 'array-contains', uid).get();
  for (const fDoc of frSnap.docs) {
    await fDoc.ref.delete().catch(() => {});
  }

  // 4. Delete AMS messages sent or received by uid
  const [amsSent, amsRec] = await Promise.all([
    db.collection('ams').where('senderUid', '==', uid).get(),
    db.collection('ams').where('recipientUid', '==', uid).get()
  ]);
  const amsSeen = new Set();
  for (const aDoc of [...amsSent.docs, ...amsRec.docs]) {
    if (!amsSeen.has(aDoc.id)) {
      amsSeen.add(aDoc.id);
      await aDoc.ref.delete().catch(() => {});
    }
  }

  // 5. Delete photos uploaded by uid (Firestore + Storage) & update parent event counts
  const uploadedPics = await db.collection('pictures').where('uploaderUid', '==', uid).get();
  const removedByEvent = new Map();
  for (const pDoc of uploadedPics.docs) {
    const p = pDoc.data();
    if (p.eventId) {
      removedByEvent.set(p.eventId, (removedByEvent.get(p.eventId) || 0) + 1);
    }
    if (p.storagePath) {
      await bucket.file(p.storagePath).delete().catch(() => {});
      const thumbPath = p.storagePath.replace(/\.webp$/, '_thumb.webp');
      if (thumbPath !== p.storagePath) {
        await bucket.file(thumbPath).delete().catch(() => {});
      }
    }
    await db.recursiveDelete(pDoc.ref);
  }
  for (const [evId, countRemoved] of removedByEvent.entries()) {
    const evRef = db.collection('events').doc(evId);
    const evSnap = await evRef.get().catch(() => null);
    if (evSnap?.exists) {
      const ev = evSnap.data();
      const nextContribs = (ev.contributors || []).filter((c) => c.uid !== uid);
      await evRef
        .update({
          pictureCount: Math.max(0, (ev.pictureCount || 0) - countRemoved),
          contributors: nextContribs,
          contributorCount: nextContribs.length
        })
        .catch(() => {});
    }
  }

  // Remove uid from tags on other users' photos
  const taggedPics = await db.collection('pictures').where('taggedUids', 'array-contains', uid).get();
  for (const pDoc of taggedPics.docs) {
    const p = pDoc.data();
    await pDoc.ref
      .update({
        taggedUids: (p.taggedUids || []).filter((x) => x !== uid),
        taggedUsers: (p.taggedUsers || []).filter((u) => u.uid !== uid)
      })
      .catch(() => {});
  }

  // 6. Delete user viewBuckets
  const vbSnap = await db.collection('viewBuckets').where('targetId', '==', uid).get();
  for (const vDoc of vbSnap.docs) {
    await vDoc.ref.delete().catch(() => {});
  }

  // 7. Delete Cloud Storage avatar + optional waitlist entry/avatar + staff role if any
  await bucket.deleteFiles({ prefix: `avatars/${uid}/` }).catch(() => {});
  if (email) {
    const emailHash = crypto.createHash('sha256').update(email).digest('hex').slice(0, 28);
    await db.collection('staffRoles').doc(emailHash).delete().catch(() => {});
    const wlRef = db.collection('waitlist').doc(emailHash);
    const wlSnap = await wlRef.get().catch(() => null);
    if (wlSnap?.exists) {
      await wlRef.delete().catch(() => {});
      await bucket.deleteFiles({ prefix: `waitlist-avatars/${emailHash}` }).catch(() => {});
      const wlCountRef = db.collection('counters').doc('waitlist');
      const wlCountSnap = await wlCountRef.get().catch(() => null);
      if (wlCountSnap?.exists) {
        await wlCountRef.update({ count: Math.max(0, Number(wlCountSnap.data().count || 1) - 1) }).catch(() => {});
      }
    }
  }

  // 8. Delete RTDB avatar pointer, live presence sessions, and shoutbox posts
  await rtdb.ref(`avatars/${uid}`).remove().catch(() => {});
  const presVal = (await rtdb.ref('presence/sessions').get().catch(() => null))?.val() || {};
  for (const [k, v] of Object.entries(presVal)) {
    if (v?.uid === uid) await rtdb.ref(`presence/sessions/${k}`).remove().catch(() => {});
  }
  const shoutVal = (await rtdb.ref('shoutbox').get().catch(() => null))?.val() || {};
  for (const [k, v] of Object.entries(shoutVal)) {
    if (v?.uid === uid) await rtdb.ref(`shoutbox/${k}`).remove().catch(() => {});
  }

  // 9. Reconcile global counters
  const [uCnt, pCnt] = await Promise.all([
    db.collection('users').count().get(),
    db.collection('pictures').where('hidden', '==', false).count().get()
  ]);
  await db
    .collection('counters')
    .doc('global')
    .set({ totalUsers: uCnt.data().count, totalPictures: pCnt.data().count }, { merge: true })
    .catch(() => {});

  // 10. Permanently delete Firebase Auth user last
  await adminAuth.deleteUser(uid).catch(() => {});
  return { deletedUid: uid, username: userData?.username || uid };
}

async function deletePictureById(picId) {
  const picRef = db.collection('pictures').doc(String(picId));
  const picSnap = await picRef.get();
  if (!picSnap.exists) return null;
  const p = picSnap.data();

  if (p.storagePath) {
    await bucket.file(p.storagePath).delete().catch(() => {});
    const thumbPath = p.storagePath.replace(/\.webp$/, '_thumb.webp');
    if (thumbPath !== p.storagePath) {
      await bucket.file(thumbPath).delete().catch(() => {});
    }
  }

  await db.recursiveDelete(picRef);

  if (p.eventId) {
    const evRef = db.collection('events').doc(String(p.eventId));
    const activeInEv = await db
      .collection('pictures')
      .where('eventId', '==', String(p.eventId))
      .where('hidden', '==', false)
      .count()
      .get();
    await evRef.update({ pictureCount: activeInEv.data().count }).catch(() => {});
  }

  const pCnt = await db.collection('pictures').where('hidden', '==', false).count().get();
  await db.collection('counters').doc('global').set({ totalPictures: pCnt.data().count }, { merge: true }).catch(() => {});

  return { picId: String(picId), eventId: p.eventId || '', eventName: p.eventName || '' };
}

/**
 * Automated Self-Service Account & Data Deletion (GDPR Art. 17 — Zero Manual Operator Work).
 * Verifies the caller's Firebase ID Token strictly so users can ONLY permanently erase their own account.
 */
export const deleteMyAccount = onRequest({ cors: true }, async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const authHeader = String(req.headers.authorization || '');
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!idToken) {
    res.status(401).json({ error: 'Login néideg fir däin Account ze läschen.' });
    return;
  }

  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(idToken);
  } catch {
    res.status(401).json({ error: 'Ongülteg Session — log dech w.e.g. nei an.' });
    return;
  }

  try {
    const result = await purgeUserAccount(decoded.uid, decoded.email || '');
    res.json({ ok: true, deletedUid: result.deletedUid });
  } catch (err) {
    console.error('deleteMyAccount error:', err);
    res.status(500).json({ error: 'Account konnt net geläscht ginn — probéier w.e.g. nach eng Kéier.' });
  }
});

// ============================================================================
// ADMIN & MODERATION API (Zero-Trust Firebase ID Token + Role-Based Access)
// ============================================================================
const BOOTSTRAP_OWNER_EMAILS = new Set(
  String(process.env.BOOTSTRAP_OWNER_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
);

function hashEmail(email) {
  return crypto.createHash('sha256').update(String(email || '').trim().toLowerCase()).digest('hex').slice(0, 28);
}

async function resolveStaffRole(decoded) {
  const uid = decoded.uid;
  const email = String(decoded.email || '').trim().toLowerCase();
  if (email && BOOTSTRAP_OWNER_EMAILS.has(email)) {
    return { role: 'owner', isOwner: true, isAdmin: true, isModerator: true, uid, email };
  }

  let docData = null;
  let isWhitelisted = false;
  if (email) {
    const docId = hashEmail(email);
    const [byEmail, wlSnap] = await Promise.all([
      db.collection('staffRoles').doc(docId).get().catch(() => null),
      db.collection('prelaunchWhitelist').doc(docId).get().catch(() => null)
    ]);
    if (byEmail?.exists) {
      docData = byEmail.data();
      if (!docData.uid) {
        byEmail.ref.update({ uid }).catch(() => {});
      }
    }
    if (wlSnap?.exists && wlSnap.data()?.whitelisted !== false) {
      isWhitelisted = true;
    }
  }
  if (!docData) {
    const byUid = await db.collection('staffRoles').where('uid', '==', uid).limit(1).get().catch(() => null);
    if (byUid && !byUid.empty) {
      docData = byUid.docs[0].data();
    }
  }

  const role = docData?.role === 'admin' ? 'admin' : docData?.role === 'moderator' ? 'moderator' : null;
  const isMod = role === 'admin' || role === 'moderator';
  return {
    role,
    isOwner: false,
    isAdmin: role === 'admin',
    isModerator: isMod,
    isWhitelisted: isWhitelisted || isMod,
    uid,
    email
  };
}

async function writeModLog(actor, action, target, details = '') {
  await db
    .collection('moderationLogs')
    .add({
      actorUid: actor.uid,
      actorEmail: actor.email || actor.uid,
      actorRole: actor.role || 'moderator',
      action,
      target: String(target || '').slice(0, 120),
      details: String(details || '').slice(0, 240),
      createdAt: Timestamp.now()
    })
    .catch(() => {});
}

export const adminApi = onRequest({ cors: true, secrets: [brevoSmtpKey] }, async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const authHeader = String(req.headers.authorization || '');
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!idToken) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(idToken);
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
    return;
  }

  const staff = await resolveStaffRole(decoded);
  const action = String(req.body?.action || '').trim();

  // Action: `me` — safe for any signed-in user to check their own role / VIP whitelist status
  if (action === 'me') {
    res.json({
      ok: true,
      role: staff.role,
      isOwner: staff.isOwner,
      isAdmin: staff.isAdmin,
      isModerator: staff.isModerator,
      isWhitelisted: Boolean(staff.isWhitelisted || staff.isOwner || staff.isModerator),
      email: staff.email
    });
    return;
  }

  // Action: `claimWaitlistProfile` — lets any signed-in user hydrate their own profile from their waitlist signup
  if (action === 'claimWaitlistProfile') {
    if (!staff.email) {
      res.json({ ok: true, profile: null });
      return;
    }
    const wlSnap = await db.collection('waitlist').doc(hashEmail(staff.email)).get().catch(() => null);
    if (!wlSnap?.exists) {
      res.json({ ok: true, profile: null });
      return;
    }
    const w = wlSnap.data();
    res.json({
      ok: true,
      profile: {
        displayName: String(w.displayName || '').trim().slice(0, 60),
        gender: ['m', 'f'].includes(w.gender) ? w.gender : '-',
        age: Math.max(18, Math.min(75, parseInt(w.age, 10) || 22)),
        isSingle: Boolean(w.isSingle),
        avatarUrl: typeof w.avatarUrl === 'string' && w.avatarUrl.startsWith('https://') ? w.avatarUrl : ''
      }
    });
    return;
  }

  if (!staff.isModerator) {
    res.status(403).json({ error: 'Moderator or Admin access required' });
    return;
  }

  try {
    // ---- 1. FULL ADMIN DASHBOARD (KPIs + Takedowns + Staff + Users + Logs) ----
    if (action === 'dashboard') {
      const [
        usersCountSnap,
        eventsCountSnap,
        agendaCountSnap,
        waitlistCounterSnap,
        waitlistCountSnap,
        picCommentsCountSnap,
        guestbookCountSnap,
        propsCountSnap,
        shoutboxSnap,
        picStatsSnap,
        flagsGroupSnap,
        staffRolesSnap,
        recentUsersSnap,
        userPrivSnap,
        modLogsSnap,
        waitlistDocsSnap,
        prelaunchWlSnap
      ] = await Promise.all([
        db.collection('users').count().get(),
        db.collection('events').count().get(),
        db.collection('agenda').count().get(),
        db.collection('counters').doc('waitlist').get(),
        db.collection('waitlist').count().get(),
        db.collectionGroup('comments').count().get(),
        db.collectionGroup('guestbook').count().get(),
        db.collectionGroup('props').count().get(),
        rtdb.ref('shoutbox').get().catch(() => null),
        db.collection('pictures').select('hidden', 'vibesTotal', 'likesTop', 'likesCool', 'likesLove').get(),
        db.collectionGroup('flags').get(),
        db.collection('staffRoles').get(),
        db.collection('users').orderBy('createdAt', 'desc').limit(150).get(),
        db.collection('userPrivate').limit(200).get(),
        db.collection('moderationLogs').orderBy('createdAt', 'desc').limit(30).get(),
        db
          .collection('waitlist')
          .select('email', 'displayName', 'position', 'avatarUrl', 'profileCompleted', 'refCode', 'referrals', 'createdAt', 'lang', 'whitelisted', 'invitedAt')
          .limit(1500)
          .get()
          .catch(() => ({ docs: [] })),
        db.collection('prelaunchWhitelist').get().catch(() => ({ docs: [] }))
      ]);

      let picturesActive = 0;
      let picturesHidden = 0;
      let pictureReactions = 0;
      const hiddenPicIds = new Set();

      picStatsSnap.forEach((d) => {
        const p = d.data();
        if (p.hidden) {
          picturesHidden += 1;
          hiddenPicIds.add(d.id);
        } else {
          picturesActive += 1;
        }
        const vTotal = Number(p.vibesTotal || 0);
        const vSum = Number(p.likesTop || 0) + Number(p.likesCool || 0) + Number(p.likesLove || 0);
        pictureReactions += Math.max(vTotal, vSum);
      });

      const shoutCount = shoutboxSnap?.exists() ? Object.keys(shoutboxSnap.val() || {}).length : 0;
      const picCommentsCount = picCommentsCountSnap.data().count;
      const guestbookCount = guestbookCountSnap.data().count;
      const propsCount = propsCountSnap.data().count;
      const totalComments = picCommentsCount + guestbookCount + propsCount + shoutCount;
      const totalReactions = pictureReactions + propsCount;
      const waitlistCount = Math.max(
        waitlistCountSnap.data().count,
        waitlistCounterSnap.exists ? Number(waitlistCounterSnap.data().count || 0) : 0
      );
      // Auto-backfill bouncing waitlist balls roster if missing or out of sync
      if (waitlistCount > 0 && (!waitlistCounterSnap.exists || !Array.isArray(waitlistCounterSnap.data()?.balls) || waitlistCounterSnap.data().balls.length < Math.min(waitlistCount, 120))) {
        syncWaitlistPublicCounter().catch(() => {});
      }

      // Build user maps for fast enrichment
      const privEmailByUid = new Map();
      userPrivSnap.forEach((d) => {
        privEmailByUid.set(d.id, String(d.data()?.email || '').trim().toLowerCase());
      });

      const staffRoleByEmail = new Map();
      const staffRoleByUid = new Map();
      for (const ownerEmail of BOOTSTRAP_OWNER_EMAILS) {
        staffRoleByEmail.set(ownerEmail, 'owner');
      }
      const staffDocs = [];
      staffRolesSnap.forEach((d) => {
        const s = d.data();
        const em = String(s.email || '').trim().toLowerCase();
        if (em && !BOOTSTRAP_OWNER_EMAILS.has(em)) {
          staffRoleByEmail.set(em, s.role);
        }
        if (s.uid && (!em || !BOOTSTRAP_OWNER_EMAILS.has(em))) {
          staffRoleByUid.set(s.uid, s.role);
        }
        staffDocs.push({ id: d.id, ...s });
      });

      const userByUid = new Map();
      const usersList = recentUsersSnap.docs.map((d) => {
        const u = d.data();
        const em = privEmailByUid.get(d.id) || '';
        const role =
          (em && staffRoleByEmail.get(em)) ||
          staffRoleByUid.get(d.id) ||
          null;
        const item = {
          uid: d.id,
          username: u.username || '',
          displayName: u.displayName || '',
          email: em,
          avatarUrl: u.avatarUrl || '',
          age: u.age || 0,
          gender: u.gender || '-',
          isSingle: Boolean(u.isSingle),
          homeTown: u.homeTown || '',
          createdAt: u.createdAt?.toDate ? u.createdAt.toDate().toISOString() : '',
          role
        };
        userByUid.set(d.id, item);
        return item;
      });

      // Build Takedown Queue ("Erofuelen") from all flags + hidden pictures
      const flagsByPicId = new Map();
      flagsGroupSnap.forEach((fDoc) => {
        const picId = fDoc.ref.parent.parent?.id;
        if (!picId) return;
        const f = fDoc.data();
        const list = flagsByPicId.get(picId) || [];
        list.push({
          id: fDoc.id,
          reporterUid: f.reporterUid || '',
          reporterName: userByUid.get(f.reporterUid)?.username || f.reporterUid?.slice(0, 8) || 'Member',
          reason: f.reason || 'Privatsphär / Eraushuelen',
          createdAt: f.createdAt?.toDate ? f.createdAt.toDate().toISOString() : ''
        });
        flagsByPicId.set(picId, list);
      });

      const takedownPicIds = Array.from(new Set([...hiddenPicIds, ...flagsByPicId.keys()]));
      const takedownSnaps = await Promise.all(
        takedownPicIds.slice(0, 80).map((pid) => db.collection('pictures').doc(pid).get())
      );

      const takedowns = takedownSnaps
        .filter((s) => s.exists)
        .map((s) => {
          const p = s.data();
          const flags = (flagsByPicId.get(s.id) || []).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
          return {
            picId: s.id,
            seq: p.seq || 0,
            eventId: p.eventId || '',
            eventName: p.eventName || '',
            locationName: p.locationName || '',
            imgUrl: p.imgUrl || '',
            thumbUrl: p.thumbUrl || p.imgUrl || '',
            caption: p.caption || '',
            uploaderUid: p.uploaderUid || '',
            uploaderName: p.uploaderName || 'Official',
            hidden: Boolean(p.hidden),
            createdAt: p.createdAt?.toDate ? p.createdAt.toDate().toISOString() : '',
            latestFlagAt: flags[0]?.createdAt || (p.createdAt?.toDate ? p.createdAt.toDate().toISOString() : ''),
            flags
          };
        })
        .sort((a, b) => (b.latestFlagAt || '').localeCompare(a.latestFlagAt || ''));

      // Build Staff Roster (Owners first, then Admins, then Moderators)
      const staffRoster = [];
      for (const ownerEmail of BOOTSTRAP_OWNER_EMAILS) {
        const matchedUser = usersList.find((u) => u.email === ownerEmail);
        staffRoster.push({
          email: ownerEmail,
          uid: matchedUser?.uid || '',
          username: matchedUser?.username || ownerEmail.split('@')[0],
          avatarUrl: matchedUser?.avatarUrl || '',
          role: 'owner',
          isOwner: true,
          addedAt: ''
        });
      }
      for (const s of staffDocs) {
        const em = String(s.email || '').trim().toLowerCase();
        if (em && BOOTSTRAP_OWNER_EMAILS.has(em)) continue;
        const matchedUser = (s.uid && userByUid.get(s.uid)) || usersList.find((u) => u.email === em);
        staffRoster.push({
          email: em,
          uid: s.uid || matchedUser?.uid || '',
          username: matchedUser?.username || s.username || em.split('@')[0],
          avatarUrl: matchedUser?.avatarUrl || '',
          role: s.role || 'moderator',
          isOwner: false,
          addedByEmail: s.addedByEmail || '',
          addedAt: s.addedAt?.toDate ? s.addedAt.toDate().toISOString() : ''
        });
      }

      const whitelistByEmail = new Map();
      (prelaunchWlSnap?.docs || []).forEach((d) => {
        const wd = d.data() || {};
        const em = String(wd.email || '').trim().toLowerCase();
        if (em && wd.whitelisted !== false) {
          whitelistByEmail.set(em, {
            invitedAt: wd.invitedAt?.toDate ? wd.invitedAt.toDate().toISOString() : '',
            lastInvitedAt: wd.lastInvitedAt?.toDate ? wd.lastInvitedAt.toDate().toISOString() : '',
            inviteCount: Number(wd.inviteCount || 1)
          });
        }
      });

      const waitlistList = (waitlistDocsSnap?.docs || [])
        .map((d) => {
          const w = d.data() || {};
          const em = String(w.email || '').trim().toLowerCase();
          const role = (em && staffRoleByEmail.get(em)) || null;
          const wlInfo = em ? whitelistByEmail.get(em) : null;
          return {
            id: d.id,
            email: em,
            displayName: String(w.displayName || '').trim(),
            position: Number(w.position || 0),
            avatarUrl: w.avatarUrl || '',
            profileCompleted: Boolean(w.profileCompleted),
            refCode: w.refCode || '',
            referrals: Number(w.referrals || 0),
            lang: ['lu', 'fr', 'de', 'en'].includes(w.lang) ? w.lang : 'lu',
            createdAt: w.createdAt?.toDate ? w.createdAt.toDate().toISOString() : '',
            role,
            whitelisted: Boolean(wlInfo),
            invitedAt: wlInfo?.lastInvitedAt || wlInfo?.invitedAt || (w.invitedAt?.toDate ? w.invitedAt.toDate().toISOString() : ''),
            inviteCount: wlInfo?.inviteCount || 0
          };
        })
        .filter((w) => w.email)
        .sort((a, b) => (a.position || 999999) - (b.position || 999999));

      const auditLogs = modLogsSnap.docs.map((d) => {
        const l = d.data();
        return {
          id: d.id,
          actorEmail: l.actorEmail || '',
          actorRole: l.actorRole || '',
          action: l.action || '',
          target: l.target || '',
          details: l.details || '',
          createdAt: l.createdAt?.toDate ? l.createdAt.toDate().toISOString() : ''
        };
      });

      res.json({
        ok: true,
        me: { role: staff.role, isOwner: staff.isOwner, isAdmin: staff.isAdmin, isModerator: staff.isModerator, email: staff.email },
        kpis: {
          users: usersCountSnap.data().count,
          waitlist: waitlistCount,
          events: eventsCountSnap.data().count,
          agenda: agendaCountSnap.data().count,
          picturesActive,
          picturesHidden,
          picturesTotal: picturesActive + picturesHidden,
          comments: totalComments,
          commentsBreakdown: {
            photos: picCommentsCount,
            guestbook: guestbookCount,
            props: propsCount,
            shoutbox: shoutCount
          },
          reactions: totalReactions,
          takedownsOpen: takedowns.length
        },
        takedowns,
        staff: staffRoster,
        users: usersList,
        waitlist: waitlistList,
        auditLogs
      });
      return;
    }

    // ---- 2. RESTORE FLAGGED / HIDDEN PICTURE ----
    if (action === 'restorePicture') {
      const picId = String(req.body?.picId || '').trim();
      if (!picId) return res.status(400).json({ error: 'Missing picId' });
      const picRef = db.collection('pictures').doc(picId);
      const picSnap = await picRef.get();
      if (!picSnap.exists) return res.status(404).json({ error: 'Picture not found' });

      await picRef.update({ hidden: false });
      const flagsSnap = await picRef.collection('flags').get();
      for (const f of flagsSnap.docs) {
        await f.ref.delete().catch(() => {});
      }
      const p = picSnap.data();
      if (p.eventId) {
        const activeInEv = await db
          .collection('pictures')
          .where('eventId', '==', String(p.eventId))
          .where('hidden', '==', false)
          .count()
          .get();
        await db.collection('events').doc(String(p.eventId)).update({ pictureCount: activeInEv.data().count }).catch(() => {});
      }
      const pCnt = await db.collection('pictures').where('hidden', '==', false).count().get();
      await db.collection('counters').doc('global').set({ totalPictures: pCnt.data().count }, { merge: true }).catch(() => {});

      await writeModLog(staff, 'restore_picture', picId, `${p.eventName || ''} (${p.locationName || ''})`);
      res.json({ ok: true, picId });
      return;
    }

    // ---- 3. PERMANENTLY DELETE PICTURE (Firestore + Storage) ----
    if (action === 'deletePicture') {
      const picId = String(req.body?.picId || '').trim();
      if (!picId) return res.status(400).json({ error: 'Missing picId' });
      const deleted = await deletePictureById(picId);
      if (!deleted) return res.status(404).json({ error: 'Picture not found' });
      await writeModLog(staff, 'delete_picture', picId, deleted.eventName);
      res.json({ ok: true, ...deleted });
      return;
    }

    // ---- 4. DELETE PHOTO COMMENT ----
    if (action === 'deletePictureComment') {
      const picId = String(req.body?.picId || '').trim();
      const commentId = String(req.body?.commentId || '').trim();
      if (!picId || !commentId) return res.status(400).json({ error: 'Missing picId or commentId' });
      await db.collection('pictures').doc(picId).collection('comments').doc(commentId).delete();
      await writeModLog(staff, 'delete_comment', `${picId}/${commentId}`, 'Photo comment removed');
      res.json({ ok: true });
      return;
    }

    // ---- 5. DELETE GUESTBOOK ENTRY ----
    if (action === 'deleteGuestbookEntry') {
      const targetUid = String(req.body?.targetUid || '').trim();
      const entryId = String(req.body?.entryId || '').trim();
      if (!targetUid || !entryId) return res.status(400).json({ error: 'Missing targetUid or entryId' });
      await db.collection('users').doc(targetUid).collection('guestbook').doc(entryId).delete();
      await writeModLog(staff, 'delete_guestbook', `${targetUid}/${entryId}`, 'Guestbook entry removed');
      res.json({ ok: true });
      return;
    }

    // ---- 6. DELETE PROFILE PROP / COMMENT ----
    if (action === 'deleteProfileProp') {
      const targetUid = String(req.body?.targetUid || '').trim();
      const propId = String(req.body?.propId || '').trim();
      if (!targetUid || !propId) return res.status(400).json({ error: 'Missing targetUid or propId' });
      await db.collection('users').doc(targetUid).collection('props').doc(propId).delete();
      const remaining = await db.collection('users').doc(targetUid).collection('props').count().get();
      await db.collection('users').doc(targetUid).update({ propsCount: remaining.data().count }).catch(() => {});
      await writeModLog(staff, 'delete_prop', `${targetUid}/${propId}`, 'Profile prop removed');
      res.json({ ok: true });
      return;
    }

    // ---- 7. DELETE LIVE SHOUTBOX MESSAGE ----
    if (action === 'deleteShout') {
      const shoutId = String(req.body?.shoutId || '').trim();
      if (!shoutId) return res.status(400).json({ error: 'Missing shoutId' });
      await rtdb.ref(`shoutbox/${shoutId}`).remove();
      await writeModLog(staff, 'delete_shout', shoutId, 'Shoutbox message removed');
      res.json({ ok: true });
      return;
    }

    // ---- 8. CLEAR USER PROFILE PICTURE ----
    if (action === 'clearUserAvatar') {
      const targetUid = String(req.body?.targetUid || '').trim();
      if (!targetUid) return res.status(400).json({ error: 'Missing targetUid' });
      const uSnap = await db.collection('users').doc(targetUid).get().catch(() => null);
      const gender = uSnap?.exists ? uSnap.data()?.gender : '-';
      const fallbackAvatar =
        gender === 'f'
          ? '/assets/avatars/avatar-2.jpg'
          : gender === 'm'
            ? '/assets/avatars/avatar-1.jpg'
            : '/assets/avatars/avatar-x-1.jpg';
      await db.collection('users').doc(targetUid).update({ avatarUrl: fallbackAvatar });
      await bucket.deleteFiles({ prefix: `avatars/${targetUid}/` }).catch(() => {});
      await rtdb.ref(`avatars/${targetUid}`).set(fallbackAvatar).catch(() => {});
      await writeModLog(staff, 'clear_avatar', targetUid, 'Profile picture reset to default');
      res.json({ ok: true, avatarUrl: fallbackAvatar });
      return;
    }

    // ---- 9. DELETE USER ACCOUNT COMPLETELY ----
    if (action === 'deleteUser') {
      const targetUid = String(req.body?.targetUid || '').trim();
      if (!targetUid) return res.status(400).json({ error: 'Missing targetUid' });
      if (targetUid === staff.uid) return res.status(400).json({ error: 'Use Settings to delete your own account.' });

      const privSnap = await db.collection('userPrivate').doc(targetUid).get().catch(() => null);
      const targetEmail = String(privSnap?.data()?.email || '').trim().toLowerCase();
      if (targetEmail && BOOTSTRAP_OWNER_EMAILS.has(targetEmail)) {
        return res.status(403).json({ error: 'Cannot delete bootstrap owner account.' });
      }
      if (!staff.isAdmin && targetEmail) {
        const targetStaff = await db.collection('staffRoles').doc(hashEmail(targetEmail)).get().catch(() => null);
        if (targetStaff?.exists && targetStaff.data()?.role === 'admin') {
          return res.status(403).json({ error: 'Moderators cannot delete Admin accounts.' });
        }
      }

      const purged = await purgeUserAccount(targetUid, targetEmail);
      await writeModLog(staff, 'delete_user', targetUid, `Purged @${purged.username}`);
      res.json({ ok: true, ...purged });
      return;
    }

    // ---- 10. ASSIGN / REVOKE MODERATOR OR ADMIN ROLE (Admin / Owner only) ----
    if (action === 'setStaffRole') {
      if (!staff.isAdmin) {
        return res.status(403).json({ error: 'Only Admins can manage moderator roles.' });
      }
      let targetEmail = String(req.body?.email || '').trim().toLowerCase();
      let targetUid = String(req.body?.uid || '').trim();
      let targetUsername = String(req.body?.username || '').trim();
      const role = String(req.body?.role || '').trim().toLowerCase();

      if (!['moderator', 'admin', 'none'].includes(role)) {
        return res.status(400).json({ error: 'Role must be moderator, admin, or none.' });
      }

      if (!targetEmail && targetUid) {
        const privSnap = await db.collection('userPrivate').doc(targetUid).get().catch(() => null);
        targetEmail = String(privSnap?.data()?.email || '').trim().toLowerCase();
        if (!targetEmail) {
          const authRec = await adminAuth.getUser(targetUid).catch(() => null);
          targetEmail = String(authRec?.email || '').trim().toLowerCase();
        }
      }
      if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
        return res.status(400).json({ error: 'Valid email address required.' });
      }
      if (BOOTSTRAP_OWNER_EMAILS.has(targetEmail)) {
        return res.status(403).json({ error: 'Owner role cannot be modified.' });
      }

      if (!targetUid) {
        const authRec = await adminAuth.getUserByEmail(targetEmail).catch(() => null);
        if (authRec) targetUid = authRec.uid;
      }
      if (targetUid && !targetUsername) {
        const uSnap = await db.collection('users').doc(targetUid).get().catch(() => null);
        if (uSnap?.exists) targetUsername = uSnap.data()?.username || '';
      }

      const docId = hashEmail(targetEmail);
      if (role === 'none') {
        await db.collection('staffRoles').doc(docId).delete();
        await writeModLog(staff, 'revoke_staff', targetEmail, 'Role removed');
      } else {
        await db.collection('staffRoles').doc(docId).set({
          email: targetEmail,
          uid: targetUid || '',
          username: targetUsername || targetEmail.split('@')[0],
          role,
          addedByUid: staff.uid,
          addedByEmail: staff.email,
          addedAt: Timestamp.now()
        });
        await writeModLog(staff, 'set_staff_role', targetEmail, `Role set to ${role}`);
      }

      res.json({ ok: true, email: targetEmail, role });
      return;
    }

    // Helper shared by single & bulk waitlist VIP invitations
    async function whitelistAndInviteOne({ email, displayName = '', lang = 'lu', customMessage = '', origin, wlSnap = null, existingWlSnap = null }) {
      const targetEmail = String(email || '').trim().toLowerCase();
      const docId = hashEmail(targetEmail);
      const [resolvedWlSnap, resolvedExistingSnap] = await Promise.all([
        wlSnap !== null ? Promise.resolve(wlSnap) : db.collection('waitlist').doc(docId).get().catch(() => null),
        existingWlSnap !== null ? Promise.resolve(existingWlSnap) : db.collection('prelaunchWhitelist').doc(docId).get().catch(() => null)
      ]);
      const wlData = resolvedWlSnap?.exists ? resolvedWlSnap.data() : {};
      const existingData = resolvedExistingSnap?.exists ? resolvedExistingSnap.data() : {};
      const wasAlreadyWhitelisted = Boolean(existingData.whitelisted);

      const cleanName = String(displayName || wlData.displayName || existingData.displayName || '').trim().slice(0, 60);
      const preferredLang = ['lu', 'fr', 'de', 'en'].includes(wlData.lang)
        ? wlData.lang
        : ['lu', 'fr', 'de', 'en'].includes(lang)
          ? lang
          : 'lu';

      const nowTs = Timestamp.now();
      const inviteCount = Number(existingData.inviteCount || 0) + 1;

      await db.collection('prelaunchWhitelist').doc(docId).set(
        {
          email: targetEmail,
          displayName: cleanName,
          whitelisted: true,
          invitedByUid: staff.uid,
          invitedByEmail: staff.email,
          invitedAt: existingData.invitedAt || nowTs,
          lastInvitedAt: nowTs,
          inviteCount
        },
        { merge: true }
      );

      if (resolvedWlSnap?.exists) {
        await resolvedWlSnap.ref.update({ whitelisted: true, invitedAt: nowTs }).catch(() => {});
      }

      // Mint a 14-day direct authentication token (redeemed via POST from /auth/invite so email scanners never burn it)
      const inviteToken = crypto.randomBytes(24).toString('hex');
      const tokenRef = db.collection('prelaunchInviteTokens').doc(inviteToken);
      await tokenRef.set({
        email: targetEmail,
        displayName: cleanName,
        createdAt: nowTs,
        expiresAt: Timestamp.fromMillis(Date.now() + 14 * 24 * 60 * 60 * 1000),
        usedAt: null,
        invitedByEmail: staff.email
      });

      const inviteUrl = `${origin}/auth/invite?t=${inviteToken}`;
      try {
        await sendWhitelistInviteEmail({
          to: targetEmail,
          displayName: cleanName,
          inviteUrl,
          lang: preferredLang,
          customMessage,
          smtpKey: brevoSmtpKey.value()
        });
      } catch (mailErr) {
        // Roll back newly created whitelist state if email delivery failed so retry can pick it up cleanly
        await tokenRef.delete().catch(() => {});
        if (!wasAlreadyWhitelisted) {
          await db.collection('prelaunchWhitelist').doc(docId).delete().catch(() => {});
          if (resolvedWlSnap?.exists) {
            await resolvedWlSnap.ref.update({ whitelisted: false }).catch(() => {});
          }
        }
        throw mailErr;
      }

      return { email: targetEmail, inviteCount, preferredLang };
    }

    // ---- 11. WHITELIST WAITLIST USER + SEND DIRECT-AUTH WELCOME EMAIL (Admin / Owner only) ----
    if (action === 'whitelistWaitlistUser') {
      if (!staff.isAdmin) {
        return res.status(403).json({ error: 'Only Admins can whitelist waitlist users.' });
      }
      const targetEmail = String(req.body?.email || '').trim().toLowerCase();
      if (!targetEmail || targetEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
        return res.status(400).json({ error: 'Valid email address required.' });
      }
      const rawOrigin = String(req.body?.origin || '').trim().replace(/\/+$/, '');
      const defaultOrigin = projectId === 'alex-lu-dev' ? 'https://dev.alex.lu' : 'https://alex.lu';
      const origin = ALLOWED_MAGIC_ORIGINS.has(rawOrigin) ? rawOrigin : defaultOrigin;
      const customMessage = String(req.body?.customMessage || '').trim().slice(0, 1200);

      const result = await whitelistAndInviteOne({
        email: targetEmail,
        displayName: req.body?.displayName || '',
        lang: req.body?.lang || 'lu',
        customMessage,
        origin
      });

      await writeModLog(
        staff,
        'whitelist_invite',
        result.email,
        `VIP invite #${result.inviteCount} sent (${result.preferredLang})`
      );
      res.json({ ok: true, email: result.email, whitelisted: true, inviteSent: true, inviteCount: result.inviteCount });
      return;
    }

    // ---- 11B. BULK WHITELIST & INVITE ALL UNINVITED WAITLIST USERS (Admin / Owner only) ----
    if (action === 'whitelistAllPending') {
      if (!staff.isAdmin) {
        return res.status(403).json({ error: 'Only Admins can bulk-invite waitlist users.' });
      }
      const rawOrigin = String(req.body?.origin || '').trim().replace(/\/+$/, '');
      const defaultOrigin = projectId === 'alex-lu-dev' ? 'https://dev.alex.lu' : 'https://alex.lu';
      const origin = ALLOWED_MAGIC_ORIGINS.has(rawOrigin) ? rawOrigin : defaultOrigin;
      const customMessage = String(req.body?.customMessage || '').trim().slice(0, 1200);
      const batchLimit = Math.min(25, Math.max(1, parseInt(req.body?.limit, 10) || 25));
      const excludeSet = new Set(
        (Array.isArray(req.body?.excludeEmails) ? req.body.excludeEmails : [])
          .map((e) => String(e || '').trim().toLowerCase())
          .filter(Boolean)
      );

      const [waitlistSnap, whitelistSnap] = await Promise.all([
        db.collection('waitlist').get(),
        db.collection('prelaunchWhitelist').get()
      ]);

      const whitelistedSet = new Set();
      whitelistSnap.forEach((d) => {
        const w = d.data() || {};
        if (w.whitelisted === false) return;
        whitelistedSet.add(d.id);
        const em = String(w.email || '').trim().toLowerCase();
        if (em) whitelistedSet.add(em);
      });

      const seenEmails = new Set();
      const pending = [];
      waitlistSnap.forEach((d) => {
        const w = d.data() || {};
        const em = String(w.email || '').trim().toLowerCase();
        if (!em || em.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) return;
        if (seenEmails.has(em) || excludeSet.has(em)) return;
        if (BOOTSTRAP_OWNER_EMAILS.has(em)) return;
        if (w.whitelisted || whitelistedSet.has(em) || whitelistedSet.has(hashEmail(em))) return;
        seenEmails.add(em);
        pending.push({
          snap: d,
          email: em,
          displayName: String(w.displayName || '').trim(),
          lang: w.lang || 'lu',
          position: Number(w.position || 999999)
        });
      });

      pending.sort((a, b) => a.position - b.position);

      const batch = pending.slice(0, batchLimit);
      let invitedCount = 0;
      const failedEmails = [];
      const CHUNK_SIZE = 4;

      for (let i = 0; i < batch.length; i += CHUNK_SIZE) {
        const chunk = batch.slice(i, i + CHUNK_SIZE);
        const results = await Promise.allSettled(
          chunk.map((item) =>
            whitelistAndInviteOne({
              email: item.email,
              displayName: item.displayName,
              lang: item.lang,
              customMessage,
              origin,
              wlSnap: item.snap,
              existingWlSnap: { exists: false, data: () => ({}) }
            })
          )
        );
        results.forEach((r, idx) => {
          if (r.status === 'fulfilled') {
            invitedCount += 1;
          } else {
            const em = chunk[idx].email;
            console.error(`whitelistAllPending failed for ${em}:`, r.reason?.message || r.reason);
            failedEmails.push(em);
          }
        });
      }

      const remainingCount = Math.max(0, pending.length - batch.length);
      if (invitedCount > 0 || failedEmails.length > 0) {
        const noteTag = customMessage ? ' (with custom note)' : '';
        await writeModLog(
          staff,
          'whitelist_invite_bulk',
          `${invitedCount} users`,
          failedEmails.length > 0
            ? `Bulk VIP invite sent to ${invitedCount} user(s)${noteTag}; ${failedEmails.length} failed`
            : `Bulk VIP invite sent to ${invitedCount} user(s)${noteTag}`
        );
      }

      res.json({
        ok: true,
        invitedCount,
        failedCount: failedEmails.length,
        failedEmails,
        remainingCount,
        totalPendingBefore: pending.length
      });
      return;
    }

    // ---- 12. REVOKE PRE-LAUNCH WHITELIST ACCESS (Admin / Owner only) ----
    if (action === 'revokeWhitelistUser') {
      if (!staff.isAdmin) {
        return res.status(403).json({ error: 'Only Admins can revoke whitelist access.' });
      }
      const targetEmail = String(req.body?.email || '').trim().toLowerCase();
      if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
        return res.status(400).json({ error: 'Valid email address required.' });
      }
      const docId = hashEmail(targetEmail);
      await db.collection('prelaunchWhitelist').doc(docId).delete().catch(() => {});
      const wlDoc = db.collection('waitlist').doc(docId);
      const wlSnap = await wlDoc.get().catch(() => null);
      if (wlSnap?.exists) {
        await wlDoc.update({ whitelisted: false }).catch(() => {});
      }
      await writeModLog(staff, 'whitelist_revoke', targetEmail, 'VIP pre-launch access revoked');
      res.json({ ok: true, email: targetEmail, whitelisted: false });
      return;
    }

    // ---- 13. TRIGGER LUXEMBOURG AGENDA & VENUES SYNC (Admin / Owner only) ----
    if (action === 'syncAgenda') {
      if (!staff.isAdmin) {
        return res.status(403).json({ error: 'Only Admins can run agenda sync.' });
      }
      const syncRes = await runLuxembourgSync();
      await writeModLog(staff, 'sync_agenda', projectId, `Synced ${syncRes.syncedCount} events, ${syncRes.venuesSeeded} venues`);
      res.json({ ok: true, ...syncRes });
      return;
    }

    res.status(400).json({ error: `Unknown action: ${action}` });
  } catch (err) {
    console.error(`adminApi [${action}] error:`, err);
    res.status(500).json({ error: err.message || 'Internal admin API error' });
  }
});

// ============================================================================
// OFFLINE AMS UNREAD REMINDER EMAIL QUEUE (Coalesced, Delay + Online Check + Cooldown)
// ============================================================================
const AMS_EMAIL_DELAY_MS = 30 * 60 * 1000;        // Wait 30 min before emailing (gives user time to read in-app)
const AMS_EMAIL_COOLDOWN_MS = 6 * 60 * 60 * 1000; // Max 1 reminder email per 6 hours per recipient
const AMS_EMAIL_ONLINE_DEFER_MS = 15 * 60 * 1000; // If currently online, re-check in 15 min
const AMS_APP_ORIGIN = projectId === 'alex-lu-dev' ? 'https://dev.alex.lu' : 'https://alex.lu';
const AMS_UNSUB_ENDPOINT = `https://europe-west1-${projectId}.cloudfunctions.net/amsEmailUnsubscribe`;

function signAmsUnsubToken(uid, secret) {
  return crypto
    .createHmac('sha256', `${String(secret || '').trim()}:ams-unsub-v1`)
    .update(String(uid || ''))
    .digest('base64url')
    .slice(0, 32);
}

function buildAmsUnsubUrl(uid, lang, secret) {
  const sig = signAmsUnsubToken(uid, secret);
  return `${AMS_UNSUB_ENDPOINT}?u=${encodeURIComponent(uid)}&t=${encodeURIComponent(sig)}&l=${encodeURIComponent(lang || 'lu')}`;
}

/**
 * Enqueue each newly created AMS message into `amsEmailQueue/{recipientUid}`.
 * Multiple messages coalesce into a single digest per recipient; once reminded,
 * those message IDs are cleared so we NEVER nag again for the same messages.
 */
export const onAmsMessageCreated = onDocumentCreated(
  {
    document: 'ams/{msgId}',
    region: 'europe-west1'
  },
  async (event) => {
    const msgId = event.params.msgId;
    const msg = event.data?.data();
    if (!msg || !msg.recipientUid || !msg.senderUid) return;
    if (msg.recipientUid === msg.senderUid) return;
    if (msg.read === true || msg.deletedByRecipient === true || msg.archived === true) return;

    const recipientUid = String(msg.recipientUid);
    const qRef = db.collection('amsEmailQueue').doc(recipientUid);
    const nowMs = Date.now();
    const nowTs = Timestamp.fromMillis(nowMs);

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(qRef);
      const cur = snap.exists ? snap.data() || {} : {};
      if (cur.optOut === true) return; // User unsubscribed from AMS email reminders
      const existingIds = Array.isArray(cur.pendingMessageIds) ? cur.pendingMessageIds : [];
      if (existingIds.includes(msgId)) return;

      const nextIds = [...existingIds, msgId].slice(-50);
      const lastSentMs = cur.lastSentAt?.toMillis ? cur.lastSentAt.toMillis() : 0;
      const earliestByDelay = nowMs + AMS_EMAIL_DELAY_MS;
      const earliestByCooldown = lastSentMs > 0 ? lastSentMs + AMS_EMAIL_COOLDOWN_MS : 0;

      // Preserve existing sendAfter if already pending (so the 30-min clock starts at the FIRST unread msg)
      const prevSendAfterMs = cur.status === 'pending' && cur.sendAfter?.toMillis ? cur.sendAfter.toMillis() : 0;
      const sendAfterMs =
        prevSendAfterMs > 0
          ? Math.max(prevSendAfterMs, earliestByCooldown)
          : Math.max(earliestByDelay, earliestByCooldown);

      tx.set(
        qRef,
        {
          recipientUid,
          status: 'pending',
          pendingMessageIds: nextIds,
          firstQueuedAt: cur.status === 'pending' && cur.firstQueuedAt ? cur.firstQueuedAt : nowTs,
          lastQueuedAt: nowTs,
          sendAfter: Timestamp.fromMillis(sendAfterMs),
          lastSentAt: cur.lastSentAt || null
        },
        { merge: true }
      );
    });
  }
);

async function resolveUserPreferredLang(uid) {
  try {
    const subSnap = await db.collection('users').doc(uid).collection('pushSubscriptions').limit(1).get();
    if (!subSnap.empty) {
      const l = String(subSnap.docs[0].data()?.lang || '').toLowerCase();
      if (['lu', 'fr', 'de', 'en'].includes(l)) return l;
    }
  } catch {
    // ignore
  }
  return 'lu';
}

/**
 * Scheduled worker (every 15 minutes):
 * - Checks queued recipients whose `sendAfter` has elapsed.
 * - Skips recipients currently online in RTDB `presence/sessions` (defers 15 min).
 * - Re-verifies every queued AMS message is still unread & not deleted.
 * - Sends ONE clean summary email listing senders X, Y, Z, then clears the queue
 *   so no duplicate reminders are ever sent for those messages.
 */
export const processAmsEmailQueue = onSchedule(
  {
    schedule: 'every 15 minutes',
    timeZone: 'Europe/Luxembourg',
    region: 'europe-west1',
    secrets: [brevoSmtpKey]
  },
  async () => {
    const smtpKey = brevoSmtpKey.value();
    if (!smtpKey) {
      console.warn('processAmsEmailQueue: BREVO_SMTP_KEY not configured, skipping.');
      return;
    }

    const pendingSnap = await db
      .collection('amsEmailQueue')
      .where('status', '==', 'pending')
      .limit(100)
      .get();

    const nowMs = Date.now();
    const nowTs = Timestamp.fromMillis(nowMs);

    // Fetch live online UIDs from RTDB presence once AND auto-prune stale/orphaned sessions (>30 min idle)
    const onlineUids = new Set();
    let prunedSessions = 0;
    try {
      const presVal = (await rtdb.ref('presence/sessions').get())?.val() || {};
      const pruneTasks = [];
      for (const [sid, session] of Object.entries(presVal)) {
        if (!session || typeof session !== 'object') {
          pruneTasks.push(rtdb.ref(`presence/sessions/${sid}`).remove().catch(() => {}));
          prunedSessions += 1;
          continue;
        }
        const hasHeartbeat = typeof session.lastActiveAt === 'number' && session.lastActiveAt > 0;
        const lastSeen = hasHeartbeat ? session.lastActiveAt : Number(session.connectedAt || 0);
        const staleLimit = hasHeartbeat ? 10 * 60 * 1000 : 30 * 60 * 1000;
        if (!lastSeen || nowMs - lastSeen > staleLimit) {
          if (!lastSeen || nowMs - lastSeen > 30 * 60 * 1000) {
            pruneTasks.push(rtdb.ref(`presence/sessions/${sid}`).remove().catch(() => {}));
            prunedSessions += 1;
          }
          continue;
        }
        if (typeof session.uid === 'string' && session.uid) {
          onlineUids.add(session.uid);
        }
      }
      if (pruneTasks.length > 0) {
        await Promise.all(pruneTasks);
      }
    } catch (err) {
      console.warn('processAmsEmailQueue: could not read/prune presence/sessions:', err?.message);
    }

    if (pendingSnap.empty) {
      if (prunedSessions > 0) {
        console.log(`processAmsEmailQueue: pruned ${prunedSessions} stale presence session(s).`);
      }
      return;
    }

    let sentEmails = 0;
    let deferredOnline = 0;
    let clearedAlreadyRead = 0;

    for (const qDoc of pendingSnap.docs) {
      const q = qDoc.data() || {};
      if (q.optOut === true) {
        await qDoc.ref.update({ status: 'unsubscribed', pendingMessageIds: [] }).catch(() => {});
        continue;
      }
      const recipientUid = q.recipientUid || qDoc.id;
      const sendAfterMs = q.sendAfter?.toMillis ? q.sendAfter.toMillis() : 0;
      if (sendAfterMs > nowMs) continue;

      const lastSentMs = q.lastSentAt?.toMillis ? q.lastSentAt.toMillis() : 0;
      if (lastSentMs > 0 && nowMs - lastSentMs < AMS_EMAIL_COOLDOWN_MS) {
        await qDoc.ref.update({
          sendAfter: Timestamp.fromMillis(lastSentMs + AMS_EMAIL_COOLDOWN_MS)
        }).catch(() => {});
        continue;
      }

      // Respect online users: never email while they are actively online
      if (onlineUids.has(recipientUid)) {
        deferredOnline += 1;
        await qDoc.ref.update({
          sendAfter: Timestamp.fromMillis(nowMs + AMS_EMAIL_ONLINE_DEFER_MS)
        }).catch(() => {});
        continue;
      }

      const pendingIds = Array.isArray(q.pendingMessageIds) ? q.pendingMessageIds.filter(Boolean) : [];
      if (pendingIds.length === 0) {
        await qDoc.ref.update({ status: 'idle', pendingMessageIds: [] }).catch(() => {});
        continue;
      }

      // Re-verify live unread status for every queued message
      const msgSnaps = await Promise.all(
        pendingIds.map((id) => db.collection('ams').doc(String(id)).get().catch(() => null))
      );
      const stillUnread = [];
      for (const s of msgSnaps) {
        if (!s || !s.exists) continue;
        const m = s.data() || {};
        if (m.recipientUid !== recipientUid) continue;
        if (m.read === true || m.deletedByRecipient === true || m.archived === true) continue;
        stillUnread.push({ id: s.id, ...m });
      }

      // User already read all queued messages -> clear queue silently
      if (stillUnread.length === 0) {
        clearedAlreadyRead += 1;
        await qDoc.ref.update({
          status: 'idle',
          pendingMessageIds: [],
          firstQueuedAt: null
        }).catch(() => {});
        continue;
      }

      // Resolve recipient email & display name
      let email = '';
      const privSnap = await db.collection('userPrivate').doc(recipientUid).get().catch(() => null);
      if (privSnap?.exists && privSnap.data()?.email) {
        email = String(privSnap.data().email).trim().toLowerCase();
      }
      if (!email) {
        const authRec = await adminAuth.getUser(recipientUid).catch(() => null);
        if (authRec?.email) email = String(authRec.email).trim().toLowerCase();
      }
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        await qDoc.ref.update({ status: 'idle', pendingMessageIds: [] }).catch(() => {});
        continue;
      }

      const userSnap = await db.collection('users').doc(recipientUid).get().catch(() => null);
      const userData = userSnap?.exists ? userSnap.data() || {} : {};
      const recipientName = String(userData.displayName || userData.username || '').trim();

      // Group unread messages by sender & resolve live display names
      const bySender = new Map();
      for (const m of stillUnread) {
        const sUid = String(m.senderUid || '');
        if (!sUid) continue;
        const entry = bySender.get(sUid) || { uid: sUid, fallbackName: m.senderName || 'Member', count: 0 };
        entry.count += 1;
        if (m.senderName) entry.fallbackName = m.senderName;
        bySender.set(sUid, entry);
      }

      const senderEntries = Array.from(bySender.values());
      const senderUserSnaps = await Promise.all(
        senderEntries.map((e) => db.collection('users').doc(e.uid).get().catch(() => null))
      );
      const senders = senderEntries
        .map((e, idx) => {
          const uSnap = senderUserSnaps[idx];
          const uData = uSnap?.exists ? uSnap.data() || {} : {};
          const liveName = String(uData.displayName || uData.username || e.fallbackName || 'Member').trim();
          return { name: liveName, count: e.count };
        })
        .sort((a, b) => b.count - a.count);

      const lang = await resolveUserPreferredLang(recipientUid);
      const unsubscribeUrl = buildAmsUnsubUrl(recipientUid, lang, smtpKey);

      try {
        await sendAmsUnreadDigestEmail({
          to: email,
          recipientName,
          senders,
          totalUnread: stillUnread.length,
          inboxUrl: `${AMS_APP_ORIGIN}/ams`,
          unsubscribeUrl,
          lang,
          smtpKey
        });
        sentEmails += 1;

        // Clear only the messages we just notified about (preserve any brand-new msg that raced in during send!)
        const notifiedSet = new Set(pendingIds);
        await db.runTransaction(async (tx) => {
          const freshSnap = await tx.get(qDoc.ref);
          const fresh = freshSnap.exists ? freshSnap.data() || {} : {};
          const freshIds = Array.isArray(fresh.pendingMessageIds) ? fresh.pendingMessageIds : [];
          const remaining = freshIds.filter((id) => !notifiedSet.has(id));
          tx.update(qDoc.ref, {
            status: remaining.length > 0 ? 'pending' : 'sent',
            pendingMessageIds: remaining,
            firstQueuedAt: remaining.length > 0 ? nowTs : null,
            lastSentAt: nowTs,
            lastSentCount: stillUnread.length,
            sendAfter: remaining.length > 0 ? Timestamp.fromMillis(nowMs + AMS_EMAIL_COOLDOWN_MS) : null
          });
        });
      } catch (err) {
        console.error(`processAmsEmailQueue: failed sending to ${recipientUid}:`, err?.message);
        // Back off 30 min on transient SMTP failure without losing the queue
        await qDoc.ref.update({
          sendAfter: Timestamp.fromMillis(nowMs + 30 * 60 * 1000)
        }).catch(() => {});
      }
    }

    console.log(
      `processAmsEmailQueue done: sent=${sentEmails}, deferredOnline=${deferredOnline}, clearedAlreadyRead=${clearedAlreadyRead}`
    );
  }
);

/**
 * 1-Click Unsubscribe / Re-subscribe Endpoint for AMS Unread Reminder Emails
 * Supports both browser GET clicks and RFC 8058 POST (List-Unsubscribe-Post: One-Click).
 */
export const amsEmailUnsubscribe = onRequest(
  {
    region: 'europe-west1',
    secrets: [brevoSmtpKey]
  },
  async (req, res) => {
    const uid = String(req.query.u || req.body?.u || '').trim();
    const token = String(req.query.t || req.body?.t || '').trim();
    const rawLang = String(req.query.l || 'lu').toLowerCase();
    const lang = ['lu', 'fr', 'de', 'en'].includes(rawLang) ? rawLang : 'lu';
    const isResub = String(req.query.action || '') === 'resub';

    const secret = brevoSmtpKey.value();
    const expected = signAmsUnsubToken(uid, secret);
    const valid =
      uid.length > 0 &&
      token.length === expected.length &&
      crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected));

    if (!valid) {
      res.status(400).send('Invalid or expired unsubscribe link.');
      return;
    }

    const qRef = db.collection('amsEmailQueue').doc(uid);
    if (isResub) {
      await qRef.set(
        {
          recipientUid: uid,
          optOut: false,
          optOutAt: null,
          status: 'idle'
        },
        { merge: true }
      );
    } else {
      await qRef.set(
        {
          recipientUid: uid,
          optOut: true,
          optOutAt: FieldValue.serverTimestamp(),
          status: 'unsubscribed',
          pendingMessageIds: [],
          firstQueuedAt: null,
          sendAfter: null
        },
        { merge: true }
      );
    }

    // RFC 8058 mail-client background POST returns 200 immediately
    if (req.method === 'POST') {
      res.status(200).json({ ok: true, optOut: !isResub });
      return;
    }

    const copy = {
      lu: {
        unsubTitle: 'Ofgemellt',
        unsubBody: 'Du kriss ab elo keng AMS E-Mail Erënnerunge méi vun alex.lu.',
        resubTitle: 'Erëm aktivéiert',
        resubBody: 'Du kriss erëm eng Kuerz-Erënnerung per E-Mail, wann s du offline nei AMS Norichte kriss.',
        resubBtn: 'Erënnerungen erëm aktivéieren',
        unsubBtn: 'Erëm ofmellen',
        homeBtn: 'Zréck op alex.lu'
      },
      fr: {
        unsubTitle: 'Désabonné',
        unsubBody: 'Tu ne recevras plus de rappels AMS par e-mail de la part d’alex.lu.',
        resubTitle: 'Réactivé',
        resubBody: 'Tu recevras à nouveau un rappel par e-mail si tu reçois des messages AMS hors ligne.',
        resubBtn: 'Réactiver les rappels',
        unsubBtn: 'Se désabonner à nouveau',
        homeBtn: 'Retour sur alex.lu'
      },
      de: {
        unsubTitle: 'Abgemeldet',
        unsubBody: 'Du erhältst ab sofort keine AMS E-Mail-Erinnerungen mehr von alex.lu.',
        resubTitle: 'Wieder aktiviert',
        resubBody: 'Du erhältst wieder eine kurze E-Mail-Erinnerung, wenn du offline neue AMS Nachrichten bekommst.',
        resubBtn: 'Erinnerungen wieder aktivieren',
        unsubBtn: 'Wieder abbestellen',
        homeBtn: 'Zurück zu alex.lu'
      },
      en: {
        unsubTitle: 'Unsubscribed',
        unsubBody: 'You will no longer receive AMS email reminders from alex.lu.',
        resubTitle: 'Re-subscribed',
        resubBody: 'You will once again receive a summary email if you have unread AMS messages while offline.',
        resubBtn: 'Re-enable email reminders',
        unsubBtn: 'Unsubscribe again',
        homeBtn: 'Back to alex.lu'
      }
    }[lang];

    const toggleUrl = isResub
      ? `${AMS_UNSUB_ENDPOINT}?u=${encodeURIComponent(uid)}&t=${encodeURIComponent(token)}&l=${encodeURIComponent(lang)}`
      : `${AMS_UNSUB_ENDPOINT}?u=${encodeURIComponent(uid)}&t=${encodeURIComponent(token)}&l=${encodeURIComponent(lang)}&action=resub`;

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.status(200).send(`<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>alex.lu · ${isResub ? copy.resubTitle : copy.unsubTitle}</title>
</head>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;padding:20px;background:#f5f3ee;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111114;">
  <div style="width:100%;max-width:440px;background:#ffffff;border:1px solid #e4e1d8;border-top:3px solid #e01e24;border-radius:12px;overflow:hidden;box-shadow:0 12px 30px rgba(17,17,20,0.08);">
    <div style="background:#111114;padding:16px 22px;border-bottom:2px solid #e01e24;color:#fff;font-size:20px;font-weight:800;letter-spacing:-0.03em;">
      alex<span style="color:#e01e24;">.lu</span>
    </div>
    <div style="padding:24px 22px;">
      <h1 style="margin:0 0 10px;font-size:21px;">${isResub ? copy.resubTitle : copy.unsubTitle}</h1>
      <p style="margin:0 0 20px;font-size:14.5px;line-height:1.55;color:#3f3f46;">${isResub ? copy.resubBody : copy.unsubBody}</p>
      <div style="display:flex;flex-wrap:wrap;gap:10px;">
        <a href="${AMS_APP_ORIGIN}" style="display:inline-block;background:#e01e24;color:#fff;text-decoration:none;font-weight:700;font-size:13.5px;padding:10px 18px;border-radius:8px;">${copy.homeBtn}</a>
        <a href="${toggleUrl}" style="display:inline-block;background:transparent;color:#3f3f46;border:1px solid #d4d4d8;text-decoration:none;font-weight:600;font-size:13.5px;padding:10px 16px;border-radius:8px;">${isResub ? copy.unsubBtn : copy.resubBtn}</a>
      </div>
    </div>
  </div>
</body>
</html>`);
  }
);
