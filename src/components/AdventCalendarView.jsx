import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Film } from 'lucide-react';
import './advent.css';

/* ============================================================================
   alex.lu Adventsfilm 2026 (by Alex Scheeck)
   24-exposure 35mm film Advent calendar — strictly date-locked to Dec 1–24,
   2026 in Europe/Luxembourg timezone (test mode disabled).
   ============================================================================ */

const CONFIG = {
  preview: false, // Test mode strictly disabled in production
  year: 2026,
  bonus: 20
};
const TZ = 'Europe/Luxembourg';
const PREVIEW = false;
const KEY = `alexlu-adventsfilm-${CONFIG.year}`;

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const shuffle = (a) => {
  const b = a.slice();
  for (let k = b.length - 1; k > 0; k--) {
    const j = Math.floor(Math.random() * (k + 1));
    [b[k], b[j]] = [b[j], b[k]];
  }
  return b;
};
const secs = (s) => `${s.toFixed(1).replace('.', ',')} s`;
const nf = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const WD = ['Sonndeg', 'Méindeg', 'Dënschdeg', 'Mëttwoch', 'Donneschdeg', 'Freideg', 'Samschdeg'];
const ART = (d) => ([4, 5, 6, 7, 14, 15, 16, 17, 24].includes(d) ? 'de' : 'den');
const SV = (p, x = '') =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${x}>${p}</svg>`;

const ICON = {
  quiz: SV('<path d="M4 4.5h16v11.5H10l-6 4.5z"/><path d="M9.8 8.6a2.3 2.3 0 1 1 3.4 2c-.8.4-1.2.9-1.2 1.6"/><path d="M12 14.6v.1"/>'),
  blitz: SV('<path d="M13.5 2 5 13.2h6.2L10.4 22 19 10.6h-6.2z"/>'),
  mem: SV('<rect x="3.5" y="7" width="10" height="13" rx="2"/><path d="M9.5 4.2A2 2 0 0 1 11 4h7.5a2 2 0 0 1 2 2v10.5a2 2 0 0 1-2 2h-2"/>'),
  est: SV('<path d="M3.5 17a8.5 8.5 0 0 1 17 0"/><path d="m12 17 4.2-5.2"/><circle cx="12" cy="17" r="1.3"/><path d="M5.6 11.2 7 12M12 8.5v1.6M18.4 11.2 17 12"/>'),
  t9: SV('<rect x="6.5" y="2" width="11" height="20" rx="3"/><rect x="8.8" y="4.5" width="6.4" height="5" rx="1"/><path d="M9.3 13h.01M12 13h.01M14.7 13h.01M9.3 15.8h.01M12 15.8h.01M14.7 15.8h.01M9.3 18.6h.01M12 18.6h.01M14.7 18.6h.01"/>'),
  snake: SV('<path d="M3 18h5.5v-5.5H14V18h5V7.5h-4.5"/><path d="M12.6 7.5h.01"/>'),
  scr: SV('<rect x="2.5" y="7.5" width="8.5" height="9" rx="1.6"/><rect x="13" y="7.5" width="8.5" height="9" rx="1.6"/><path d="m4.9 14.3 1.85-4.6 1.85 4.6M5.5 12.8h2.5"/><path d="M15.3 9.9h4l-4 4.4h4"/>'),
  cas: SV('<rect x="2.5" y="5" width="19" height="14" rx="2"/><circle cx="8.3" cy="11" r="2.1"/><circle cx="15.7" cy="11" r="2.1"/><path d="M10.4 11h3.2M6.5 19l1.4-3h8.2l1.4 3"/>'),
  catch: SV('<path d="M4.5 12h15l-1.8 8.5H6.3z"/><path d="M8 12a4 4 0 0 1 8 0"/><path d="M12 2.5v3.5M9 4.5l1 2M15 4.5l-1 2"/>'),
  star: SV('<path d="m12 3 2.7 5.7 6.2.8-4.6 4.3 1.2 6.2L12 17l-5.5 3 1.2-6.2-4.6-4.3 6.2-.8z"/>'),
  lock: SV('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  x: SV('<path d="M6 6l12 12M18 6 6 18"/>', 'stroke-width="2.4"')
};

const TICKET_PATH =
  'M7.5 6.5H24.5C27.8 6.5 29.8 8.3 31.6 11.4L33.2 14.1C34.6 16.4 37.8 16.4 38.7 13.8L39.2 12.2C40.5 8.1 45.2 6.6 48.6 9.3L60.3 18.6C62.1 20 62.1 22 60.3 23.4L48.6 32.7C45.2 35.4 40.5 33.9 39.2 29.8L38.7 28.2C37.8 25.6 34.6 25.6 33.2 27.9L31.6 30.6C29.8 33.7 27.8 35.5 24.5 35.5H7.5C3.4 35.5 1.2 31.2 3.1 27.6L5.2 23.6C6.1 22 6.1 20 5.2 18.4L3.1 14.4C1.2 10.8 3.4 6.5 7.5 6.5Z';
const TICKET = `<svg viewBox="0 0 64 42" aria-hidden="true"><path d="${TICKET_PATH}" fill="#E01E24"/></svg>`;

const DAYS = [
  {
    t: 'quiz',
    n: "D'Joer 2000",
    s: "Dräi Froen iwwer d'Joer 2000. Wierm d'Daumen op!",
    r: ['Eng Äntwert pro Fro', 'All richteg Äntwert gëtt Punkten'],
    c: {
      q: [
        { q: 'Wéi en Handy hat 2000 bal jiddereen an der Täsch?', a: ['Nokia 3310', 'iPhone', 'BlackBerry', 'Motorola Razr'], f: 'Den 3310 koum am September 2000 eraus, mam Spill Snake II drop.' },
        { q: 'Wéi vill Zeeche passen an eng SMS?', a: ['160', '140', '200', '99'], f: 'Méi laang? Dann huet et zwou SMSe kascht.' },
        { q: 'Mat wat huet een 2000 am Internet gechat?', a: ['MSN Messenger', 'WhatsApp', 'Instagram', 'TikTok'], f: 'MSN Messenger koum 1999 eraus. WhatsApp gouf et eréischt 2009.' }
      ]
    }
  },
  { t: 'blitz', n: 'De séierste Fotograf', s: 'Fréier war den alex.lu-Fotograf op all Party. Wéi séier bass du?', r: ['Dréck, soubal de Blëtz kënnt', 'Ze fréi gedréckt kascht Zäit', '5 Ronnen'], c: { n: 5 } },
  { t: 'mem', n: 'Fréier-Memory', s: 'Kassett, Diskett, Pager: fann déi gläich Kaarten.', r: ['Ëmmer zwou Kaarten opmaachen', 'Wéineg Versich, vill Punkten'], c: { i: ['📼', '💾', '📟', '☎️', '💿', '🕹️', '📺', '📷'] } },
  {
    t: 'est',
    n: 'Frang oder Euro?',
    s: 'Erënners du dech nach un de Frang? Dräi Mol schätzen.',
    r: ['Schieber réckelen, Tipp ofginn', 'Wat méi no, wat méi Punkten'],
    c: {
      r: [
        { q: '1 Euro war wéi vill Lëtzebuerger Frang?', min: 10, max: 80, step: 0.1, dec: 1, ans: 40.3399, adec: 4, tol: 15, u: 'Frang', f: 'Dee Kurs gouf fir ëmmer festgeluecht.' },
        { q: 'Eng Patt kascht haut 4 €. Wéi vill wier dat a Frang?', min: 0, max: 400, step: 1, ans: 161.3596, tol: 70, u: 'Frang', f: '4 × 40,3399 = 161 Frang.' },
        { q: 'Eng Pizza fir 14 €. Wéi vill a Frang?', min: 0, max: 1200, step: 5, ans: 564.7586, tol: 220, u: 'Frang', f: '14 × 40,3399 = 565 Frang.' }
      ]
    }
  },
  { t: 't9', n: 'SMS wéi fréier', s: 'Schreif MOIEN op der aler Handy-Tastatur. All Tast e puer Mol drécken, wéi 2000.', r: ['Eng Tast méi dacks drécken = nächste Buschtaf', 'Wat méi séier, wat méi Punkten'], c: { w: 'MOIEN', par: 8, max: 32, h: 'M an O leien op der selwechter Tast: waart kuerz oder dréck ▶.' } },
  { t: 'catch', n: 'Kleeschen-Dag', s: "Haut ass Kleeschen! Fänk d'Séissegkeeten. Mä opgepasst: d'Rutt vum Housécker kascht Punkten.", r: ['Fanger lénks a riets réckelen', '30 Sekonnen'], c: { good: ['🍫', '🍬', '🍊', '🍪', '🥜'], bad: 'rutt', col: '#e01e24', dur: 30 } },
  { t: 'scr', n: 'Wuertsalat', s: 'Dräi Lëtzebuerger Wierder sinn duerchernee geroden. Setz se erëm zesummen.', r: ['Buschtawen an der richteger Reiefolleg drécken', 'En Tipp kascht 10 Punkten'], c: { w: [{ w: 'FOUER', h: 'Glacis, Autoscooter, Fouerfësch' }, { w: 'KLEESCHEN', h: 'Kënnt de 6. Dezember' }, { w: 'STAMMDËSCH', h: 'Do sëtzen all Woch déi selwecht Leit' }] } },
  {
    t: 'quiz',
    n: 'Ausgoen zu Lëtzebuerg',
    s: "Véier Froen iwwer d'Plazen, wou mer fort gaange sinn.",
    r: ['Eng Äntwert pro Fro', 'All richteg Äntwert gëtt Punkten'],
    c: {
      q: [
        { q: 'Den Atelier zu Hollerich huet 1995 opgemaach. Wat war do virdrun?', a: ['E Renault-Garage fir Camionen', 'E Schluechthaus', 'E Kino', 'Eng Brauerei'], f: "D'Dieren sinn den 23. Oktober 1995 opgaangen." },
        { q: "Wat war d'Kulturfabrik zu Esch fréier?", a: ["D'Schluechthaus vun der Stad", 'Eng Brauerei', 'Eng Gare', 'Eng Schoul'], f: "D'Schluechthaus huet 1979 zougemaach. 1998 ass d'Kufa offiziell nei opgaangen." },
        { q: "Op wat fir engem Terrain leien d'Rives de Clausen?", a: ['Op der aler Mousel-Brauerei', 'Op der aler Schmelz', 'Op enger aler Kasär', 'Op engem ale Parking'], f: "D'Rives sinn 2008 opgaangen. De Mousel gëtt zënter 2000 zu Diekirch gebraut." },
        { q: "Wou steet d'Rockhal?", a: ['Esch-Belval', 'Kierchbierg', 'Bouneweg', 'Ettelbréck'], f: 'Opgaangen den 23. September 2005, mat Plaz fir 6.500 Leit.' }
      ]
    }
  },
  { t: 'cas', n: 'De Bläistëft-Trick', s: "D'Kassett ass um Enn. Spull se mam Bläistëft zréck!", r: ['Dréi mam Fanger am Krees ëm déi lénks Spull', 'Wat méi séier, wat méi Punkten'], c: { n: 8, par: 7, max: 28 } },
  { t: 'snake', n: 'Snake', s: "Wéi um Handy vu fréier: Iess d'Äppel, net d'Mauer an net dech selwer.", r: ["Wëschen oder d'Tasten 2, 4, 6, 8", 'All Apel gëtt 8 Punkten'], c: { sp: 165, min: 85, pp: 8 } },
  { t: 'blitz', n: 'Paparazzi', s: 'Nëmmen de wäisse Blëtz zielt. Beim roude Blëtz: Fanger ewech!', r: ['Wäiss: sou séier wéi méiglech drécken', 'Rout: net drécken', '7 Ronnen'], c: { n: 7, nogo: true } },
  {
    t: 'quiz',
    n: 'Technik vu fréier',
    s: 'Kassett, Diskett, Video: weess de nach, wéi dat goung?',
    r: ['Eng Äntwert pro Fro', 'All richteg Äntwert gëtt Punkten'],
    c: {
      q: [
        { q: 'Wéi vill Minutte Musek passen op eng Säit vun enger C90-Kassett?', a: ['45', '30', '60', '90'], f: 'C90 heescht 90 Minutten am Ganzen, also 45 pro Säit.' },
        { q: 'Wéi vill Daten passen op eng 3,5-Zoll-Diskett?', a: ['1,44 MB', '14,4 MB', '144 MB', '1,44 GB'], f: 'Eng eenzeg Handy-Foto vun haut ass dacks méi grouss.' },
        { q: 'Wéi laang konnt een op eng E-180-Videokassett ophuelen?', a: ['3 Stonnen', '1 Stonn', '180 Sekonnen', '18 Stonnen'], f: 'Am Long-Play-Modus souguer 6 Stonnen.' },
        { q: 'Wéini koum de Walkman vu Sony eraus?', a: ['1979', '1969', '1989', '1995'], f: "Am Summer 1979, fir d'éischt a Japan." }
      ]
    }
  },
  { t: 'mem', n: 'Chrëschtmaart-Memory', s: 'Fann déi gläich Kaarten, ier de Glühwäin kal gëtt.', r: ['Ëmmer zwou Kaarten opmaachen', 'Wéineg Versich, vill Punkten'], c: { i: ['🍷', '🎄', '⭐', '🕯️', '🍪', '❄️', '🔔', '🎁'] } },
  { t: 't9', n: 'PROST per SMS', s: "Schreif PROST, esou séier wéi méiglech. Soss gëtt d'Patt waarm!", r: ['Eng Tast méi dacks drécken = nächste Buschtaf', 'Wat méi séier, wat méi Punkten'], c: { w: 'PROST', par: 8, max: 32, h: 'P an R leien op der selwechter Tast: waart kuerz oder dréck ▶.' } },
  {
    t: 'est',
    n: 'Lëtzebuerg a Zuelen',
    s: "Wéi gutt kenns du d'Land? Dräi Mol schätzen.",
    r: ['Schieber réckelen, Tipp ofginn', 'Wat méi no, wat méi Punkten'],
    c: {
      r: [
        { q: 'Wéi vill Kilometer ass Lëtzebuerg vun Norden no Süden?', min: 20, max: 250, step: 1, ans: 82, tol: 50, u: 'km', f: '82 km vun Norden no Süden, 57 km vu Westen no Osten.' },
        { q: 'Wéi vill Gemengen huet Lëtzebuerg?', min: 20, max: 300, step: 1, ans: 100, tol: 70, u: 'Gemengen', f: 'Zënter September 2023 sinn et genee 100.' },
        { q: "Wéi ee Joer gouf d'Schueberfouer gegrënnt?", min: 1000, max: 1950, step: 5, ans: 1340, tol: 250, u: '', f: '1340, vum Jang dem Blannen. Ufanks war et e grousse Maart.' }
      ]
    }
  },
  { t: 'catch', n: 'Schnéi fänken', s: "Fänk d'Schnéiflacken. Mä opgepasst: kee giele Schnéi!", r: ['Fanger lénks a riets réckelen', '30 Sekonnen'], c: { good: ['❄️'], bad: 'yellow', col: '#7fb3d9', dur: 30 } },
  { t: 'scr', n: 'Chrëschtdag-Wuertsalat', s: "Dräi Wierder fir d'Chrëschtzäit, all duerchernee.", r: ['Buschtawen an der richteger Reiefolleg drécken', 'En Tipp kascht 10 Punkten'], c: { w: [{ w: 'KADDO', h: 'Läit ënnert dem Chrëschtbeemchen' }, { w: 'SCHNÉI', h: 'Wäiss a kal' }, { w: 'CHRËSCHTDAG', h: 'De 25. Dezember' }] } },
  {
    t: 'quiz',
    n: 'Traditiounen',
    s: 'Wéi gutt kenns du eis Lëtzebuerger Bräicher?',
    r: ['Eng Äntwert pro Fro', 'All richteg Äntwert gëtt Punkten'],
    c: {
      q: [
        { q: "Op wéi eng Adress schreiwen d'Kanner dem Kleeschen?", a: ['Am Himmelsland', 'Um Nordpol', 'Am Éislek', 'Zu Clausen'], f: "Kleeschen, 1, Spillstrooss, L-3290 Am Himmelsland. D'Post huet extra e Sekretariat fir de Kleeschen." },
        { q: 'Wat bréngt den Housécker, wann ee net brav war?', a: ['Eng Rutt', 'Kuelen', 'Eng Mandarin', 'E Pak Bréiwer'], f: "Brav Kanner kréien hir Kaddoen an d'Schlappen." },
        { q: 'Wéini ass Stiefesdag?', a: ['26. Dezember', '24. Dezember', '6. Januar', '31. Dezember'], f: 'De 24. ass Hellegowend, de 25. Chrëschtdag.' },
        { q: 'Wéini gëtt et Péckvillercher?', a: ['Um Éimaischen', 'Op der Schueberfouer', 'Um Nationalfeierdag', 'Um Kleeschen'], f: 'Den Ouschtermëndeg, zu Lëtzebuerg-Stad an zu Nospelt.' }
      ]
    }
  },
  { t: 'snake', n: 'Snake Turbo', s: 'Déi selwecht Schlaang, mä vill méi séier. Hal dech fest!', r: ["Wëschen oder d'Tasten 2, 4, 6, 8", 'All Apel gëtt 10 Punkten'], c: { sp: 115, min: 62, pp: 10 } },
  { t: 'cas', n: "Mixtape fir d'Party", s: "D'Mixtape fir d'Party muss zréckgespullt ginn. Dës Kéier ass d'Band méi laang.", r: ['Dréi mam Fanger am Krees ëm déi lénks Spull', 'Wat méi séier, wat méi Punkten'], c: { n: 12, par: 10, max: 38 } },
  { t: 'mem', n: 'Disco-Memory', s: 'Zwanzeg Kaarten, eng Danzfläch: fann déi gläich Kaarten.', r: ['Ëmmer zwou Kaarten opmaachen', 'Wéineg Versich, vill Punkten'], c: { i: ['🎤', '🎧', '🍸', '💃', '🕺', '🎶', '🔊', '🥂', '🎷', '🎸'] } },
  { t: 'catch', n: 'Kaddoen fänken', s: "Fänk all d'Kaddoen. Strëmp zielen net: déi kaschte Punkten!", r: ['Fanger lénks a riets réckelen', '30 Sekonnen'], c: { good: ['🎁'], bad: '🧦', col: '#e01e24', dur: 30 } },
  {
    t: 'quiz',
    n: "D'Internet vun den 2000er",
    s: 'Modem, Google, YouTube: wéi gutt erënners du dech?',
    r: ['Eng Äntwert pro Fro', 'All richteg Äntwert gëtt Punkten'],
    c: {
      q: [
        { q: 'Wéi koum een fréier doheem an den Internet?', a: ["Mam Modem iwwer d'Telefonslinn", 'Iwwer Satellit am Gaart', 'Mat enger Diskett', 'Iwwer de Fernseh'], f: 'Dat huet gepiipst a gekrätzt. A wärenddeem konnt keen telefonéieren.' },
        { q: 'Wéi ee Joer gouf Google gegrënnt?', a: ['1998', '1994', '2002', '2005'], f: 'Vun zwee Studenten aus Stanford.' },
        { q: 'Wat war dat éischt Video op YouTube (2005)?', a: ['E Mann am Zoo', 'Eng Kaz um Piano', 'E Musekclip', 'E Fussballmatch'], f: '19 Sekonne laang, virun den Elefanten.' },
        { q: 'Wéi ee Joer koum dat éischt iPhone?', a: ['2007', '2004', '2010', '2001'], f: 'Bis dohin hat bal all Handy nach Tasten.' }
      ]
    }
  },
  {
    t: 'quiz',
    ic: 'star',
    n: 'Grand Final',
    s: 'Déi lescht Dier! Fënnef Froen, da gëtt däi Film entwéckelt.',
    r: ['Eng Äntwert pro Fro', 'All richteg Äntwert gëtt Punkten'],
    c: {
      q: [
        { q: 'Wéi ee Joer steet um alex.lu-Logo?', a: ['2000', '1995', '2005', '2010'], f: 'alex.lu gëtt et zënter 2000. An elo ass et zréck.' },
        { q: 'Wéi vill Frang war 1 Euro?', a: ['40,3399', '42,50', '39,99', '50'], f: "D'Euro-Bargeld koum den 1. Januar 2002." },
        { q: 'Wéi dacks huet Lëtzebuerg den Eurovision gewonnen?', a: ['5 Mol', '2 Mol', 'Nach ni', '3 Mol'], f: '1961, 1965, 1972, 1973 an 1983.' },
        { q: 'Wéi heescht déi grouss Fouer um Glacis?', a: ['Schueberfouer', 'Éimaischen', 'Octave', 'Bretzelsonndeg'], f: 'Zënter 1340! Gegrënnt vum Jang dem Blannen.' },
        { q: 'Wat gëtt et op all Chrëschtmaart?', a: ['Gromperekichelcher', 'Péckvillercher', 'Fouerfësch', 'Bretzelen'], f: 'An e Glühwäin dobäi: wat méi kal, wat besser.' }
      ]
    }
  }
];

const PAL = [
  ['255,61,127', '255,179,71'],
  ['70,200,255', '255,61,127'],
  ['255,213,107', '224,30,36'],
  ['176,124,255', '70,200,255'],
  ['255,138,61', '255,213,107'],
  ['255,61,127', '176,124,255']
];
const rng = (seed) => {
  let s = ((seed * 9301 + 49297) % 2147483646) + 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};
const bokehSpec = (d) => {
  const r = rng(d * 7 + 3);
  const p = PAL[d % PAL.length];
  const c = [];
  for (let k = 0; k < 10; k++) c.push({ col: p[k % 2], a: 0.32 + r() * 0.5, rad: 5 + r() * 14, x: r(), y: r() });
  return { p, c, ang: 150 + r() * 40 };
};
const bokeh = (d, sc) => {
  const b = bokehSpec(d);
  const g = b.c.map((o) => {
    const a = o.a.toFixed(2);
    const rad = Math.round(o.rad * sc);
    return `radial-gradient(circle ${rad}px at ${Math.round(o.x * 100)}% ${Math.round(o.y * 100)}%,rgba(${o.col},${a}) 0,rgba(${o.col},${a}) 55%,rgba(${o.col},0) 100%)`;
  });
  g.push(`linear-gradient(${Math.round(b.ang)}deg,rgba(${b.p[0]},.3),rgba(10,8,14,1) 72%)`);
  return g.join(',');
};

export function AdventCalendarView({ onBack, onToast }) {
  const rootRef = useRef(null);
  const sheetRef = useRef(null);
  const onToastRef = useRef(onToast);
  onToastRef.current = onToast;

  useEffect(() => {
    const root = rootRef.current;
    const sheet = sheetRef.current;
    if (!root || !sheet) return undefined;

    const $ = (s, r = root) => r.querySelector(s);
    const $$ = (s, r = root) => [...r.querySelectorAll(s)];
    const toast = (msg) => onToastRef.current?.(msg);

    let S = { v: 1, doors: {} };
    const load = () => {
      try {
        const j = JSON.parse(localStorage.getItem(KEY) || 'null');
        if (j && j.v === 1 && j.doors) S = j;
      } catch {
        // ignore storage errors
      }
    };
    const save = () => {
      try {
        localStorage.setItem(KEY, JSON.stringify(S));
      } catch {
        // ignore storage errors
      }
    };

    const luxParts = () => {
      const o = {};
      for (const p of new Intl.DateTimeFormat('en-GB', {
        timeZone: TZ,
        year: 'numeric',
        month: 'numeric',
        day: 'numeric'
      }).formatToParts(new Date())) {
        o[p.type] = +p.value;
      }
      return o;
    };
    const curDay = () => {
      const p = luxParts();
      if (p.year < CONFIG.year || (p.year === CONFIG.year && p.month < 12)) return 0;
      if (p.year > CONFIG.year || p.day > 24) return 25;
      return p.day;
    };
    const isOpen = (d) => PREVIEW || curDay() >= d;
    const played = (d) => !!(S.doors[d] && S.doors[d].best != null);
    const totals = () => {
      let pts = 0;
      let pics = 0;
      for (const k in S.doors) {
        const r = S.doors[k];
        if (r.best != null) {
          pts += r.best;
          pics++;
        }
        if (r.on) pts += CONFIG.bonus;
      }
      return { pts, pics };
    };
    const rankOf = (p) =>
      p >= 2200 ? 'Legend vum Nuetsliewen' : p >= 1600 ? 'Chef-Fotograf' : p >= 1000 ? 'Partyfotograf' : p >= 400 ? 'Hobbyfotograf' : 'Knipser';
    const streak = () => {
      let d = Math.min(curDay(), 24);
      if (!d) return 0;
      if (!(S.doors[d] && S.doors[d].on)) d--;
      let n = 0;
      while (d >= 1 && S.doors[d] && S.doors[d].on) {
        n++;
        d--;
      }
      return n;
    };
    const nextUnplayed = () => {
      const lim = Math.min(curDay(), 24);
      for (let d = 1; d <= lim; d++) if (!played(d)) return d;
      return 0;
    };
    const record = (d, pts) => {
      const r = S.doors[d] || { best: null, plays: 0, on: false };
      const prev = r.best;
      r.plays++;
      let bonus = 0;
      if (!PREVIEW && curDay() === d && !r.on) {
        r.on = true;
        bonus = CONFIG.bonus;
      }
      if (prev == null || pts > prev) r.best = pts;
      S.doors[d] = r;
      save();
      return { prev, bonus, isNew: prev == null, better: prev != null && pts > prev };
    };

    const board = $('#advBoard');
    const todayBox = $('#advTodayBox');
    const sPts = $('#advSPts');
    const sPics = $('#advSPics');
    const sStr = $('#advSStr');
    const rankEl = $('#advRank');
    const bsub = $('#advBsub');
    const storyBtn = $('#advStoryBtn');
    const shareBtn = $('#advShareBtn');
    const resetBtn = $('#advResetBtn');

    const pt = sheet.querySelector('#advPt');
    const pb = sheet.querySelector('#advPb');
    const px = sheet.querySelector('#advPx');
    px.innerHTML = ICON.x;

    const doorHTML = (d) => {
      const o = DAYS[d - 1];
      const ic = ICON[o.ic || o.t];
      const today = curDay() === d;
      let inner;
      let label;
      if (played(d)) {
        inner = `<span class="l pos" style="background:${bokeh(d, 1)}"><b class="num">${d}</b><i class="ic">${ic}</i><em class="sc">${S.doors[d].best}</em></span>`;
        label = `Dier ${d}: ${o.n}, ${S.doors[d].best} Punkten`;
      } else if (isOpen(d)) {
        inner = `<span class="l neg"><b class="num">${d}</b><i class="ic">${ic}</i></span>`;
        label = `Dier ${d}: ${o.n}${today ? ', haut op' : ', op'}`;
      } else {
        inner = `<span class="l unx"><b class="big">${d}</b><i class="lk">${ICON.lock}</i></span>`;
        label = `Dier ${d}, nach zou`;
      }
      return `<button class="adv-door${today ? ' today' : ''}" type="button" data-d="${d}" aria-label="${esc(label)}">${inner}${today ? '<span class="adv-chip">Haut</span>' : ''}</button>`;
    };

    const renderBoard = () => {
      let h = '';
      for (let s = 0; s < 6; s++) {
        h += '<div class="adv-strip"><div class="adv-row">';
        for (let k = 1; k <= 4; k++) h += doorHTML(s * 4 + k);
        h += '</div></div>';
      }
      board.innerHTML = h;
    };

    let cdTimer = null;
    const tickCountdown = () => {
      clearInterval(cdTimer);
      const T = Date.UTC(CONFIG.year, 10, 30, 23, 0, 0);
      const f = () => {
        const el = $('#advCdv');
        if (!el) {
          clearInterval(cdTimer);
          return;
        }
        let ms = T - Date.now();
        if (ms <= 0) {
          clearInterval(cdTimer);
          renderAll();
          return;
        }
        const dd = Math.floor(ms / 864e5);
        ms -= dd * 864e5;
        const hh = Math.floor(ms / 36e5);
        ms -= hh * 36e5;
        const mm = Math.floor(ms / 6e4);
        const ss = Math.floor((ms - mm * 6e4) / 1e3);
        el.textContent = (dd ? `${dd} ${dd === 1 ? 'Dag' : 'Deeg'}, ` : '') + [hh, mm, ss].map((v) => String(v).padStart(2, '0')).join(':');
      };
      f();
      cdTimer = setInterval(f, 1000);
    };

    const renderTop = () => {
      const c = curDay();
      const { pts, pics } = totals();
      const st = streak();
      sPts.textContent = nf(pts);
      sPics.textContent = `${pics}/24`;
      sStr.textContent = st === 1 ? '1 Dag' : `${st} Deeg`;
      rankEl.innerHTML = `Däin Titel: <b>${esc(rankOf(pts))}</b>`;
      bsub.textContent = `${pics} vu 24 entwéckelt${pts ? `, ${nf(pts)} Punkten` : ''}`;
      const nu = nextUnplayed();

      if (c === 0) {
        todayBox.innerHTML = `<div class="adv-cd"><span>Déi éischt Dier geet op den 1. Dezember an</span><span class="adv-mono" id="advCdv"></span></div>`;
        tickCountdown();
      } else if (c <= 24) {
        clearInterval(cdTimer);
        todayBox.innerHTML = played(c)
          ? `<p class="adv-lead">Dier ${c} ass gespillt. ${c < 24 ? `Muer geet Dier ${c + 1} op.` : 'De Film ass voll!'}</p>${nu ? `<button class="adv-btn ghost wide" type="button" data-open="${nu}">Dier ${nu} nospillen</button>` : ''}`
          : `<button class="adv-btn wide" type="button" data-open="${c}">Dier ${c} opmaachen</button>`;
      } else {
        clearInterval(cdTimer);
        todayBox.innerHTML = `<p class="adv-lead">All Dieren sinn op. ${pics < 24 ? 'Nach net alles entwéckelt? Elo nospillen!' : 'Chapeau, de ganze Film ass entwéckelt!'}</p>${nu ? `<button class="adv-btn wide" type="button" data-open="${nu}">Dier ${nu} opmaachen</button>` : ''}`;
      }
    };

    const renderAll = () => {
      renderTop();
      renderBoard();
    };

    /* ---- MINI-GAME ENGINES ---- */
    const ENG = {};

    ENG.quiz = (el, c, done) => {
      let i = 0;
      let ok = 0;
      const n = c.q.length;
      const show = () => {
        const it = c.q[i];
        const opts = shuffle(it.a.map((t, k) => ({ t, k })));
        el.innerHTML = `<div class="prog"><span>Fro ${i + 1}/${n}</span><span class="pips">${c.q
          .map((_, k) => `<i class="${k < i ? 'd' : k === i ? 'c' : ''}"></i>`)
          .join('')}</span></div><h3 class="q">${esc(it.q)}</h3><div class="opts">${opts
          .map((o) => `<button class="opt" type="button" data-k="${o.k}">${esc(o.t)}</button>`)
          .join('')}</div><div class="fact" hidden></div><button class="adv-btn wide nx" type="button" hidden>${i + 1 < n ? 'Weider' : 'Resultat'}</button>`;
        $$('.opt', el).forEach((b) => {
          b.onclick = () => {
            if (b.disabled) return;
            const right = +b.dataset.k === 0;
            if (right) ok++;
            $$('.opt', el).forEach((x) => {
              x.disabled = true;
              if (+x.dataset.k === 0) x.classList.add('ok');
            });
            if (!right) b.classList.add('no');
            const f = $('.fact', el);
            f.hidden = false;
            f.innerHTML = `<b>${right ? 'Richteg!' : 'Leider net.'}</b>${esc(it.f)}`;
            const nx = $('.nx', el);
            nx.hidden = false;
            nx.focus({ preventScroll: true });
            nx.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            nx.onclick = () => {
              i++;
              if (i < n) show();
              else done(Math.round((100 * ok) / n), `${ok}/${n} richteg`);
            };
          };
        });
      };
      show();
      return () => {};
    };

    ENG.est = (el, c, done) => {
      let i = 0;
      let sum = 0;
      const per = [33, 33, 34];
      const fmt = (v, dec) => v.toLocaleString('de-DE', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: false });
      const show = () => {
        const r = c.r[i];
        const dec = r.dec || 0;
        let v = r.min + Math.round((r.max - r.min) / 2 / r.step) * r.step;
        el.innerHTML = `<div class="prog"><span>Ronn ${i + 1}/${c.r.length}</span><span>${sum} Punkten</span></div><h3 class="q">${esc(r.q)}</h3>
        <div class="val"><button class="pm" type="button" data-s="-1" aria-label="Manner">−</button><output><span id="ev"></span><small>${esc(r.u)}</small></output><button class="pm" type="button" data-s="1" aria-label="Méi">+</button></div>
        <input id="er" type="range" min="${r.min}" max="${r.max}" step="${r.step}" value="${v}" aria-label="Däin Tipp"><div class="ends"><span>${fmt(r.min, dec)}</span><span>${fmt(r.max, dec)}</span></div>
        <button class="adv-btn wide go" type="button">Tipp ofginn</button><div class="fact" hidden></div><button class="adv-btn wide nx" type="button" hidden>${i + 1 < c.r.length ? 'Weider' : 'Resultat'}</button>`;
        const rg = $('#er', el);
        const out = $('#ev', el);
        const upd = () => {
          v = +rg.value;
          out.textContent = fmt(v, dec);
          rg.style.setProperty('--p', `${((v - r.min) / (r.max - r.min)) * 100}%`);
        };
        rg.oninput = upd;
        upd();
        $$('.pm', el).forEach((b) => {
          b.onclick = () => {
            rg.value = clamp(+rg.value + +b.dataset.s * r.step, r.min, r.max);
            upd();
          };
        });
        $('.go', el).onclick = (e) => {
          e.currentTarget.hidden = true;
          rg.disabled = true;
          $$('.pm', el).forEach((b) => {
            b.disabled = true;
          });
          const pts = Math.round(per[i] * Math.max(0, 1 - Math.abs(v - r.ans) / r.tol));
          sum += pts;
          const f = $('.fact', el);
          f.hidden = false;
          f.innerHTML = `<b>Richteg: ${esc(fmt(r.ans, r.adec ?? dec))} ${esc(r.u)}</b>Däin Tipp: ${esc(fmt(v, dec))}. Dat gëtt +${pts} Punkten. ${esc(r.f)}`;
          const nx = $('.nx', el);
          nx.hidden = false;
          nx.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          nx.onclick = () => {
            i++;
            if (i < c.r.length) show();
            else done(sum, 'Dräi Mol geschat');
          };
        };
      };
      show();
      return () => {};
    };

    ENG.mem = (el, c, done) => {
      const icons = c.i;
      const pairs = icons.length;
      const cards = shuffle([...icons, ...icons]);
      let first = null;
      let lock = false;
      let moves = 0;
      let found = 0;
      let tm = null;
      el.innerHTML = `<div class="prog"><span>Versich: <b id="mv">0</b></span><span>Fonnt: <b id="mf">0</b>/${pairs}</span></div><div class="grid${cards.length === 20 ? ' g20' : ''}">${cards
        .map((e, k) => `<button class="card" type="button" data-k="${k}" aria-label="Kaart ${k + 1}"><span class="in"><span class="bk">${TICKET}</span><span class="fc">${e}</span></span></button>`)
        .join('')}</div>`;
      const mv = $('#mv', el);
      const mf = $('#mf', el);
      $$('.card', el).forEach((b) => {
        b.onclick = () => {
          if (lock || b.classList.contains('up')) return;
          b.classList.add('up');
          b.setAttribute('aria-label', cards[b.dataset.k]);
          if (!first) {
            first = b;
            return;
          }
          moves++;
          mv.textContent = moves;
          const a = first;
          first = null;
          if (cards[a.dataset.k] === cards[b.dataset.k]) {
            a.classList.add('got');
            b.classList.add('got');
            found++;
            mf.textContent = found;
            if (found === pairs) {
              const pts = clamp(Math.round(100 - ((moves - pairs) * 40) / pairs), 25, 100);
              tm = setTimeout(() => done(pts, `${moves} Versich`), 700);
            }
          } else {
            lock = true;
            tm = setTimeout(() => {
              a.classList.remove('up');
              b.classList.remove('up');
              a.setAttribute('aria-label', 'Kaart');
              b.setAttribute('aria-label', 'Kaart');
              lock = false;
            }, 780);
          }
        };
      });
      return () => clearTimeout(tm);
    };

    ENG.blitz = (el, c, done) => {
      const R = c.n || 5;
      let r = 0;
      let phase = 'idle';
      let t0 = 0;
      let tm = null;
      let red = false;
      const times = [];
      el.innerHTML = `<div class="prog"><span>Ronn <b id="br">1</b>/${R}</span><span id="bl"></span></div><button class="pad" id="pad" type="button"><span class="msg">Dréck hei fir unzefänken</span></button><div class="chips" id="bc"></div>`;
      const pad = $('#pad', el);
      const msg = $('.msg', pad);
      const br = $('#br', el);
      const bc = $('#bc', el);
      const set = (cls, txt) => {
        pad.className = `pad ${cls}`;
        msg.textContent = txt;
      };
      const chip = (txt, bad) => bc.insertAdjacentHTML('beforeend', `<span class="${bad ? 'bad' : ''}">${esc(txt)}</span>`);
      const arm = () => {
        phase = 'wait';
        set('wait', 'Waart op de Blëtz …');
        tm = setTimeout(fire, 1200 + Math.random() * 2600);
      };
      const fire = () => {
        red = !!c.nogo && r > 0 && Math.random() < 0.38;
        phase = 'flash';
        t0 = performance.now();
        set(red ? 'red' : 'flash', red ? 'NET drécken!' : 'ELO!');
        if (red) {
          tm = setTimeout(() => {
            chip('Gutt gewaart', false);
            next();
          }, 1100);
        }
      };
      const next = () => {
        r++;
        if (r >= R) return end();
        br.textContent = r + 1;
        phase = 'pause';
        set('', 'Nächst Ronn …');
        tm = setTimeout(arm, 850);
      };
      const end = () => {
        phase = 'end';
        const avg = times.length ? times.reduce((a, b) => a + b, 0) / times.length : 420;
        const pts = clamp(Math.round(100 - (avg - 250) * 0.25), 15, 100);
        set('', `Duerchschnëtt: ${Math.round(avg)} ms`);
        tm = setTimeout(() => done(pts, `Duerchschnëtt ${Math.round(avg)} ms`), 1000);
      };
      const hit = (e) => {
        if (e) e.preventDefault();
        if (phase === 'idle') {
          arm();
          return;
        }
        if (phase === 'wait') {
          clearTimeout(tm);
          times.push(850);
          chip('Ze fréi!', true);
          phase = 'pause';
          set('early', 'Ze fréi! Dat kascht Zäit.');
          tm = setTimeout(next, 900);
          return;
        }
        if (phase === 'flash') {
          clearTimeout(tm);
          if (red) {
            times.push(850);
            chip('Rout gedréckt', true);
            phase = 'pause';
            set('early', 'Dat war rout!');
            tm = setTimeout(next, 900);
            return;
          }
          const ms = Math.round(performance.now() - t0);
          times.push(ms);
          chip(`${ms} ms`, false);
          phase = 'pause';
          set('', `${ms} ms`);
          tm = setTimeout(next, 900);
        }
      };
      pad.addEventListener('pointerdown', hit);
      pad.addEventListener('keydown', (e) => {
        if (e.key === ' ' || e.key === 'Enter') hit(e);
      });
      pad.addEventListener('click', (e) => e.preventDefault());
      return () => clearTimeout(tm);
    };

    ENG.t9 = (el, c, done) => {
      const W = c.w;
      const K = [
        ['1', '.,?!'],
        ['2', 'ABC'],
        ['3', 'DEF'],
        ['4', 'GHI'],
        ['5', 'JKL'],
        ['6', 'MNO'],
        ['7', 'PQRS'],
        ['8', 'TUV'],
        ['9', 'WXYZ'],
        ['*', '⌫'],
        ['0', '␣'],
        ['#', '▶']
      ];
      const L = Object.fromEntries(K);
      let txt = '';
      let pend = null;
      let last = 0;
      let tm = null;
      let t0 = 0;
      let tick = null;
      let fin = false;
      el.innerHTML = `<div class="phone"><div class="lcd"><div class="lt"><span>Schreif:</span><b>${esc(W)}</b></div><div class="lx" id="lx"></div><div class="lb"><span id="lt">0,0 s</span><span>ABC</span></div></div><div class="keys">${K.map(
        ([k, l]) =>
          `<button class="key" type="button" data-k="${k}" aria-label="${k === '*' ? 'Läschen' : k === '#' ? 'Weider' : k === '0' ? 'Espace' : `Tast ${k} ${l}`}"><b>${k === '*' ? '⌫' : k === '#' ? '▶' : k}</b><small>${k === '*' ? 'C' : k === '#' ? 'OK' : k === '0' ? '␣' : l}</small></button>`
      ).join('')}</div></div><p class="hint">${esc(c.h)}</p>`;
      const lx = $('#lx', el);
      const lt = $('#lt', el);
      const letter = (p) => L[p.k][p.i];
      const check = () => {
        const full = txt + (pend ? letter(pend) : '');
        if (!fin && full === W) {
          fin = true;
          clearInterval(tick);
          clearTimeout(tm);
          const s = (performance.now() - t0) / 1000;
          lt.textContent = secs(s);
          const pts = clamp(Math.round(100 - ((s - c.par) * 75) / (c.max - c.par)), 25, 100);
          setTimeout(() => done(pts, `${secs(s)} fir ${W}`), 650);
        }
      };
      const paint = () => {
        lx.innerHTML = `${esc(txt)}${pend ? `<u>${esc(letter(pend))}</u>` : ''}<i class="cur"></i>`;
        check();
      };
      const commit = () => {
        if (pend) {
          txt += letter(pend);
          pend = null;
        }
        clearTimeout(tm);
      };
      const press = (k) => {
        if (fin) return;
        if (!t0) {
          t0 = performance.now();
          tick = setInterval(() => {
            lt.textContent = secs((performance.now() - t0) / 1000);
          }, 100);
        }
        if (k === '*') {
          if (pend) {
            pend = null;
            clearTimeout(tm);
          } else txt = txt.slice(0, -1);
          paint();
          return;
        }
        if (k === '#') {
          commit();
          paint();
          return;
        }
        if (k === '0') {
          commit();
          txt += ' ';
          paint();
          return;
        }
        const now = performance.now();
        if (pend && pend.k === k && now - last < 1100) pend.i = (pend.i + 1) % L[k].length;
        else {
          commit();
          pend = { k, i: 0 };
        }
        last = now;
        clearTimeout(tm);
        tm = setTimeout(() => {
          commit();
          paint();
        }, 1100);
        paint();
      };
      $$('.key', el).forEach((b) => {
        b.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          b.classList.add('hit');
          setTimeout(() => b.classList.remove('hit'), 120);
          press(b.dataset.k);
        });
        b.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            press(b.dataset.k);
          }
        });
      });
      const onKey = (e) => {
        if (/^[0-9*#]$/.test(e.key)) {
          e.preventDefault();
          press(e.key);
        } else if (e.key === 'Backspace') {
          e.preventDefault();
          press('*');
        }
      };
      window.addEventListener('keydown', onKey);
      paint();
      return () => {
        clearInterval(tick);
        clearTimeout(tm);
        window.removeEventListener('keydown', onKey);
      };
    };

    ENG.snake = (el, c, done) => {
      const N = 15;
      const pad = [
        ['', 'sp'],
        ['2', '↑'],
        ['', 'sp'],
        ['4', '←'],
        ['5', '●'],
        ['6', '→'],
        ['', 'sp'],
        ['8', '↓'],
        ['', 'sp']
      ];
      el.innerHTML = `<div class="phone"><div class="lcd lcd-s"><div class="lt"><span>Äppel</span><b id="sa">0</b></div><canvas id="sc" aria-label="Snake Spillfeld"></canvas><div class="lmsg" id="sm">Dréck eng Tast oder wësch, fir unzefänken</div></div><div class="keys">${pad
        .map(([k, l]) =>
          l === 'sp'
            ? '<span class="key sp"></span>'
            : `<button class="key" type="button" data-k="${k}" aria-label="${{ 2: 'Erop', 4: 'Lénks', 5: 'Start', 6: 'Riets', 8: 'Erof' }[k]}"><b>${k}</b><small>${l}</small></button>`
        )
        .join('')}</div></div>`;
      const cv = $('#sc', el);
      const sa = $('#sa', el);
      const sm = $('#sm', el);
      const lcd = $('.lcd', el);
      const x = cv.getContext('2d');
      let cell = 16;
      let snake;
      let dir;
      let queue;
      let food;
      let apples = 0;
      let state = 'ready';
      let tm = null;
      let speed = c.sp;
      let flash = 0;

      const size = () => {
        const w = Math.min(lcd.clientWidth - 22, 300);
        cell = Math.max(10, Math.floor(w / N));
        const pxSize = cell * N;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        cv.width = pxSize * dpr;
        cv.height = pxSize * dpr;
        cv.style.width = `${pxSize}px`;
        cv.style.height = `${pxSize}px`;
        x.setTransform(dpr, 0, 0, dpr, 0, 0);
        draw();
      };
      const place = () => {
        do {
          food = { x: Math.floor(Math.random() * N), y: Math.floor(Math.random() * N) };
        } while (snake.some((s) => s.x === food.x && s.y === food.y));
      };
      const reset = () => {
        snake = [
          { x: 7, y: 7 },
          { x: 6, y: 7 },
          { x: 5, y: 7 }
        ];
        dir = { x: 1, y: 0 };
        queue = [];
        apples = 0;
        speed = c.sp;
        place();
      };
      const draw = () => {
        if (!snake) return;
        const pxSize = cell * N;
        x.fillStyle = '#a9c25f';
        x.fillRect(0, 0, pxSize, pxSize);
        x.strokeStyle = 'rgba(29,40,16,.55)';
        x.lineWidth = 2;
        x.strokeRect(1, 1, pxSize - 2, pxSize - 2);
        x.fillStyle = '#1d2810';
        snake.forEach((s, i) => {
          const p = i === 0 ? 1 : 2;
          x.fillRect(s.x * cell + p, s.y * cell + p, cell - p * 2, cell - p * 2);
        });
        const fx = food.x * cell;
        const fy = food.y * cell;
        const h = cell / 2;
        x.fillRect(fx + h - 2, fy + 2, 4, cell - 4);
        x.fillRect(fx + 2, fy + h - 2, cell - 4, 4);
        if (flash) {
          x.fillStyle = 'rgba(29,40,16,.35)';
          x.fillRect(0, 0, pxSize, pxSize);
        }
      };
      const over = () => {
        state = 'over';
        flash = 1;
        draw();
        const pts = Math.min(100, apples * c.pp);
        sm.textContent = `Game over! ${apples} ${apples === 1 ? 'Apel' : 'Äppel'}`;
        tm = setTimeout(() => done(pts, `${apples} ${apples === 1 ? 'Apel' : 'Äppel'} giess`), 1300);
      };
      const step = () => {
        if (state !== 'run') return;
        if (queue.length) {
          const nd = queue.shift();
          if (nd.x !== -dir.x || nd.y !== -dir.y) dir = nd;
        }
        const h = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
        const eat = h.x === food.x && h.y === food.y;
        if (h.x < 0 || h.y < 0 || h.x >= N || h.y >= N || snake.some((s, i) => (eat || i < snake.length - 1) && s.x === h.x && s.y === h.y)) {
          return over();
        }
        snake.unshift(h);
        if (eat) {
          apples++;
          sa.textContent = apples;
          speed = Math.max(c.min, speed - 4);
          place();
        } else {
          snake.pop();
        }
        draw();
        tm = setTimeout(step, speed);
      };
      const goDir = (nd) => {
        if (state === 'over') return;
        if (state === 'ready') {
          state = 'run';
          sm.textContent = 'Iess d’Äppel!';
          if (nd && !(nd.x === -1 && nd.y === 0)) dir = nd;
          tm = setTimeout(step, speed);
          return;
        }
        const lastD = queue.length ? queue[queue.length - 1] : dir;
        if (nd && (nd.x !== lastD.x || nd.y !== lastD.y) && queue.length < 3) queue.push(nd);
      };
      const D = { 2: { x: 0, y: -1 }, 4: { x: -1, y: 0 }, 6: { x: 1, y: 0 }, 8: { x: 0, y: 1 } };
      $$('.key[data-k]', el).forEach((b) =>
        b.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          b.classList.add('hit');
          setTimeout(() => b.classList.remove('hit'), 110);
          goDir(D[b.dataset.k] || null);
        })
      );
      const onKey = (e) => {
        const m = { ArrowUp: 2, ArrowLeft: 4, ArrowRight: 6, ArrowDown: 8, w: 2, a: 4, d: 6, s: 8, 2: 2, 4: 4, 6: 6, 8: 8 }[e.key];
        if (m) {
          e.preventDefault();
          goDir(D[m]);
        } else if (e.key === ' ' || e.key === '5') {
          e.preventDefault();
          goDir(null);
        }
      };
      window.addEventListener('keydown', onKey);
      let sx = null;
      let sy = null;
      lcd.addEventListener('pointerdown', (e) => {
        sx = e.clientX;
        sy = e.clientY;
      });
      lcd.addEventListener('pointermove', (e) => {
        if (sx === null) return;
        const dx = e.clientX - sx;
        const dy = e.clientY - sy;
        if (Math.abs(dx) < 22 && Math.abs(dy) < 22) return;
        goDir(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? D[6] : D[4]) : dy > 0 ? D[8] : D[2]);
        sx = e.clientX;
        sy = e.clientY;
      });
      const endSw = () => {
        sx = null;
      };
      lcd.addEventListener('pointerup', endSw);
      lcd.addEventListener('pointercancel', endSw);
      reset();
      const ro = new ResizeObserver(size);
      ro.observe(lcd);
      size();
      return () => {
        clearTimeout(tm);
        state = 'over';
        ro.disconnect();
        window.removeEventListener('keydown', onKey);
      };
    };

    ENG.catch = (el, c, done) => {
      el.innerHTML = `<div class="prog"><span>Zäit: <b id="ct">${c.dur}</b> s</span><span>Gefaangen: <b id="cg">0</b></span></div><div class="cfig" id="cf"><canvas id="cc"></canvas><div class="cmsg" id="cm"><span>Réckel de Fanger lénks a riets.</span><button class="adv-btn" type="button" id="cgo">Lass!</button></div></div>`;
      const cf = $('#cf', el);
      const cv = $('#cc', el);
      const x = cv.getContext('2d');
      const ct = $('#ct', el);
      const cg = $('#cg', el);
      const cm = $('#cm', el);
      let Wd = 300;
      let Ht = 400;
      let bx = 150;
      let items = [];
      let good = 0;
      let bad = 0;
      let t0 = 0;
      let lastT = 0;
      let spawn = 0;
      let raf = 0;
      let run = false;
      let hurt = 0;
      const EF = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
      const size = () => {
        const r = cf.getBoundingClientRect();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        Wd = r.width;
        Ht = r.height;
        cv.width = Wd * dpr;
        cv.height = Ht * dpr;
        x.setTransform(dpr, 0, 0, dpr, 0, 0);
        bx = clamp(bx, 0, Wd);
        if (!run) draw();
      };
      const bw = () => clamp(Wd * 0.24, 78, 120);
      const rr = (X, Y, w, h, r) => {
        x.beginPath();
        x.moveTo(X + r, Y);
        x.arcTo(X + w, Y, X + w, Y + h, r);
        x.arcTo(X + w, Y + h, X, Y + h, r);
        x.arcTo(X, Y + h, X, Y, r);
        x.arcTo(X, Y, X + w, Y, r);
        x.closePath();
      };
      const drawBad = (o) => {
        x.save();
        x.translate(o.x, o.y);
        x.rotate(o.rot);
        if (c.bad === 'rutt') {
          x.strokeStyle = '#8a5a2b';
          x.lineWidth = 3;
          x.lineCap = 'round';
          for (let k = -2; k <= 2; k++) {
            x.beginPath();
            x.moveTo(0, 15);
            x.lineTo(k * 5.5, -17);
            x.stroke();
          }
          x.strokeStyle = '#e01e24';
          x.lineWidth = 5;
          x.beginPath();
          x.moveTo(-7, 7);
          x.lineTo(7, 7);
          x.stroke();
        } else if (c.bad === 'yellow') {
          const g = x.createRadialGradient(-5, -5, 2, 0, 0, 16);
          g.addColorStop(0, '#fff6b0');
          g.addColorStop(1, '#d9bd2c');
          x.fillStyle = g;
          x.beginPath();
          x.arc(0, 0, 15, 0, 7);
          x.fill();
          x.fillStyle = 'rgba(120,95,10,.45)';
          x.beginPath();
          x.arc(4, 3, 3, 0, 7);
          x.arc(-5, 5, 2, 0, 7);
          x.fill();
        } else {
          x.font = `32px ${EF}`;
          x.textAlign = 'center';
          x.textBaseline = 'middle';
          x.fillText(c.bad, 0, 0);
        }
        x.restore();
      };
      const draw = () => {
        x.clearRect(0, 0, Wd, Ht);
        for (const o of items) {
          if (o.bad) drawBad(o);
          else {
            x.font = `${o.s}px ${EF}`;
            x.textAlign = 'center';
            x.textBaseline = 'middle';
            x.fillText(o.e, o.x, o.y);
          }
        }
        const w = bw();
        const y = Ht - 50;
        x.fillStyle = c.col;
        x.beginPath();
        x.moveTo(bx - w / 2, y);
        x.lineTo(bx + w / 2, y);
        x.lineTo(bx + w / 2 - 12, y + 36);
        x.lineTo(bx - w / 2 + 12, y + 36);
        x.closePath();
        x.fill();
        x.fillStyle = 'rgba(0,0,0,.18)';
        for (let k = 1; k < 4; k++) x.fillRect(bx - w / 2 + 8 + (k * (w - 16)) / 4, y + 6, 2, 26);
        x.fillStyle = '#f5f3ee';
        rr(bx - w / 2 - 5, y - 8, w + 10, 13, 6.5);
        x.fill();
        if (hurt > 0) {
          x.fillStyle = `rgba(224,30,36,${hurt * 0.35})`;
          x.fillRect(0, 0, Wd, Ht);
        }
      };
      const loop = (t) => {
        if (!run) return;
        const dt = Math.min(0.05, (t - lastT) / 1000);
        lastT = t;
        const el2 = (t - t0) / 1000;
        const left = Math.max(0, c.dur - el2);
        ct.textContent = Math.ceil(left);
        spawn -= dt * 1000;
        if (spawn <= 0) {
          const isBad = Math.random() < 0.27;
          items.push({
            x: 20 + Math.random() * (Wd - 40),
            y: -24,
            v: (140 + el2 * 6) * (0.85 + Math.random() * 0.3),
            bad: isBad,
            e: c.good[Math.floor(Math.random() * c.good.length)],
            s: 28 + Math.random() * 10,
            rot: (Math.random() - 0.5) * 0.8
          });
          spawn = Math.max(380, 700 - el2 * 10);
        }
        const w = bw();
        const y = Ht - 50;
        items = items.filter((o) => {
          o.y += o.v * dt;
          if (o.y + 14 >= y && o.y - 14 <= y + 22 && Math.abs(o.x - bx) <= w / 2 + 8) {
            if (o.bad) {
              bad++;
              hurt = 1;
            } else {
              good++;
              cg.textContent = good;
            }
            return false;
          }
          return o.y < Ht + 30;
        });
        hurt = Math.max(0, hurt - dt * 2.5);
        draw();
        if (left <= 0) {
          run = false;
          const pts = clamp(good * 4 - bad * 10, 0, 100);
          cm.hidden = false;
          cm.innerHTML = `<span>Zäit eriwwer! ${good} gefaangen${bad ? `, ${bad} Feeler` : ''}.</span>`;
          setTimeout(() => done(pts, `${good} gefaangen, ${bad} Feeler`), 1200);
          return;
        }
        raf = requestAnimationFrame(loop);
      };
      const move = (e) => {
        const r = cf.getBoundingClientRect();
        bx = clamp(e.clientX - r.left, 0, Wd);
        if (!run) draw();
      };
      cf.addEventListener('pointerdown', move);
      cf.addEventListener('pointermove', move);
      const onKey = (e) => {
        if (e.key === 'ArrowLeft') {
          bx = clamp(bx - 28, 0, Wd);
          e.preventDefault();
        }
        if (e.key === 'ArrowRight') {
          bx = clamp(bx + 28, 0, Wd);
          e.preventDefault();
        }
      };
      window.addEventListener('keydown', onKey);
      $('#cgo', el).onclick = (e) => {
        e.stopPropagation();
        cm.hidden = true;
        run = true;
        t0 = lastT = performance.now();
        spawn = 300;
        raf = requestAnimationFrame(loop);
      };
      const ro = new ResizeObserver(size);
      ro.observe(cf);
      size();
      bx = Wd / 2;
      draw();
      return () => {
        run = false;
        cancelAnimationFrame(raf);
        ro.disconnect();
        window.removeEventListener('keydown', onKey);
      };
    };

    ENG.scr = (el, c, done) => {
      let i = 0;
      let sum = 0;
      const per = [33, 33, 34];
      let t0 = 0;
      let hints = 0;
      let tiles = [];
      let fill = [];
      let lockN = 0;
      let busy = false;
      let tm = null;
      const show = () => {
        const w = c.w[i].w;
        const L = [...w];
        hints = 0;
        fill = [];
        lockN = 0;
        busy = false;
        t0 = performance.now();
        do {
          tiles = shuffle(L);
        } while (tiles.join('') === w && L.length > 1);
        el.innerHTML = `<div class="prog"><span>Wuert ${i + 1}/${c.w.length}</span><span>${sum} Punkten</span></div><p class="shint">${esc(c.w[i].h)}</p><div class="slots" id="sl"></div><div class="tiles" id="tl"></div><div class="srow"><button class="sbtn" type="button" id="sh">Tipp (−10)</button><button class="sbtn" type="button" id="sc">Läschen</button><button class="sbtn" type="button" id="ss">Iwwersprangen</button></div>`;
        paint();
        $('#sh', el).onclick = () => {
          if (busy || lockN >= L.length - 1) return;
          hints++;
          fill = [];
          const used = new Set();
          for (let k = 0; k <= lockN; k++) {
            const idx = tiles.findIndex((t, j) => t === L[k] && !used.has(j));
            used.add(idx);
            fill.push(idx);
          }
          lockN++;
          paint();
        };
        $('#sc', el).onclick = () => {
          if (busy) return;
          fill = fill.slice(0, lockN);
          paint();
        };
        $('#ss', el).onclick = () => {
          if (busy) return;
          busy = true;
          fill = [];
          const used = new Set();
          L.forEach((ch) => {
            const idx = tiles.findIndex((t, j) => t === ch && !used.has(j));
            used.add(idx);
            fill.push(idx);
          });
          paint();
          $('#sl', el).classList.add('ok');
          tm = setTimeout(nextW, 1100);
        };
      };
      const paint = () => {
        const w = c.w[i].w;
        const L = [...w];
        $('#sl', el).innerHTML = L.map((_, k) => {
          const f = fill[k];
          return `<button class="slot${f != null ? ' f' : ''}${k < lockN ? ' h' : ''}" type="button" data-k="${k}" aria-label="Plaz ${k + 1}">${f != null ? esc(tiles[f]) : ''}</button>`;
        }).join('');
        $('#tl', el).innerHTML = tiles
          .map((t, j) => `<button class="tile${fill.includes(j) ? ' used' : ''}" type="button" data-j="${j}">${esc(t)}</button>`)
          .join('');
        $$('.tile', el).forEach((b) => {
          b.onclick = () => {
            if (busy) return;
            const j = +b.dataset.j;
            if (fill.includes(j) || fill.length >= L.length) return;
            fill.push(j);
            paint();
            if (fill.length === L.length) check();
          };
        });
        $$('.slot', el).forEach((b) => {
          b.onclick = () => {
            if (busy) return;
            const k = +b.dataset.k;
            if (k < lockN || fill[k] == null) return;
            fill = fill.slice(0, k);
            paint();
          };
        });
      };
      const check = () => {
        const w = c.w[i].w;
        const got = fill.map((j) => tiles[j]).join('');
        const sl = $('#sl', el);
        if (got === w) {
          busy = true;
          sl.classList.add('ok');
          const s = (performance.now() - t0) / 1000;
          const pts = Math.max(8, per[i] - hints * 10 - Math.max(0, Math.floor((s - 15) / 3)));
          sum += pts;
          tm = setTimeout(nextW, 800);
        } else {
          busy = true;
          sl.classList.add('bad');
          tm = setTimeout(() => {
            busy = false;
            fill = fill.slice(0, lockN);
            paint();
          }, 650);
        }
      };
      const nextW = () => {
        i++;
        if (i < c.w.length) show();
        else done(sum, 'Dräi Wierder');
      };
      show();
      return () => clearTimeout(tm);
    };

    ENG.cas = (el, c, done) => {
      const teeth = [0, 60, 120, 180, 240, 300]
        .map((a) => `<rect x="-1.6" y="-10.5" width="3.2" height="4.6" rx="1" fill="#18181b" transform="rotate(${a})"/>`)
        .join('');
      el.innerHTML = `<div class="prog"><span>Spull! <b id="kp">0</b>%</span><span id="kt">0,0 s</span></div>
      <div class="deck" id="deck"><svg viewBox="0 0 320 200" role="img" aria-label="Kassett mat Bläistëft">
      <defs><clipPath id="advCasWin"><rect x="70" y="64" width="180" height="68" rx="30"/></clipPath></defs>
      <rect x="6" y="6" width="308" height="188" rx="14" fill="#2a2a31" stroke="#3d3d46" stroke-width="2"/>
      <circle cx="20" cy="20" r="4" fill="#3d3d46"/><circle cx="300" cy="20" r="4" fill="#3d3d46"/><circle cx="20" cy="180" r="4" fill="#3d3d46"/><circle cx="300" cy="180" r="4" fill="#3d3d46"/>
      <rect x="26" y="20" width="268" height="124" rx="9" fill="#f5f3ee"/>
      <path d="M26 29a9 9 0 0 1 9-9h250a9 9 0 0 1 9 9v19H26z" fill="#e01e24"/>
      <text x="40" y="41" font-family="Space Grotesk,sans-serif" font-weight="700" font-size="17" fill="#fff" letter-spacing="-.8">alex.lu</text>
      <text x="280" y="40" text-anchor="end" font-family="JetBrains Mono,monospace" font-weight="700" font-size="11" fill="#fff">MIX 2000 · A</text>
      <rect x="70" y="64" width="180" height="68" rx="30" fill="#0d0d10"/>
      <g clip-path="url(#advCasWin)"><circle id="tl" cx="104" cy="98" r="22" fill="#4a3426"/><circle id="tr" cx="216" cy="98" r="44" fill="#4a3426"/></g>
      <g transform="translate(104 98)"><g id="rl"><circle r="12" fill="#f5f3ee"/><circle r="7.5" fill="#18181b"/>${teeth}</g></g>
      <g transform="translate(216 98)"><g id="rr"><circle r="12" fill="#f5f3ee"/><circle r="7.5" fill="#18181b"/>${teeth}</g></g>
      <path d="M72 194 86 156h148l14 38" fill="#1f1f25" stroke="#3d3d46" stroke-width="2"/>
      <circle cx="118" cy="176" r="4" fill="#0d0d10"/><circle cx="202" cy="176" r="4" fill="#0d0d10"/>
      <g transform="translate(104 98)"><g id="pen" transform="rotate(-145)"><rect x="-3" y="-5" width="92" height="10" fill="#f2c14e"/><rect x="-3" y="-1.3" width="92" height="2.6" fill="#d9a536"/><rect x="89" y="-5" width="11" height="10" fill="#c9c5bc"/><rect x="100" y="-5" width="10" height="10" rx="2" fill="#e8858a"/></g></g>
      </svg></div><div class="bar"><i id="kb"></i></div><p class="hint">Dréi mam Fanger am Krees ëm déi lénks Spull.</p>`;
      const deck = $('#deck', el);
      const svg = $('svg', deck);
      const kp = $('#kp', el);
      const kt = $('#kt', el);
      const kb = $('#kb', el);
      const rl = $('#rl', el);
      const rr = $('#rr', el);
      const tl = $('#tl', el);
      const tr = $('#tr', el);
      const pen = $('#pen', el);
      let sum = 0;
      let lastA = null;
      let t0 = 0;
      let tick = null;
      let fin = false;
      let active = null;
      const target = 2 * Math.PI * c.n;
      const ang = (e) => {
        const r = svg.getBoundingClientRect();
        const cx = r.left + (104 * r.width) / 320;
        const cy = r.top + (98 * r.height) / 200;
        const dx = e.clientX - cx;
        const dy = e.clientY - cy;
        if (Math.hypot(dx, dy) < 8) return null;
        return Math.atan2(dy, dx);
      };
      const upd = () => {
        const p = Math.min(1, Math.abs(sum) / target);
        const deg = (sum * 180) / Math.PI;
        rl.setAttribute('transform', `rotate(${deg.toFixed(1)})`);
        rr.setAttribute('transform', `rotate(${(deg * 1.7).toFixed(1)})`);
        tl.setAttribute('r', (22 + 24 * p).toFixed(1));
        tr.setAttribute('r', (46 - 24 * p).toFixed(1));
        kp.textContent = Math.floor(p * 100);
        kb.style.width = `${p * 100}%`;
        if (p >= 1 && !fin) {
          fin = true;
          clearInterval(tick);
          const s = (performance.now() - t0) / 1000;
          kt.textContent = secs(s);
          const pts = clamp(Math.round(100 - ((s - c.par) * 75) / (c.max - c.par)), 25, 100);
          setTimeout(() => done(pts, `${secs(s)} fir ${c.n} Ronnen`), 600);
        }
      };
      deck.addEventListener('pointerdown', (e) => {
        if (fin) return;
        e.preventDefault();
        active = e.pointerId;
        try {
          deck.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        lastA = ang(e);
        if (lastA !== null) pen.setAttribute('transform', `rotate(${((lastA * 180) / Math.PI).toFixed(1)})`);
        if (!t0) {
          t0 = performance.now();
          tick = setInterval(() => {
            kt.textContent = secs((performance.now() - t0) / 1000);
          }, 100);
        }
      });
      deck.addEventListener('pointermove', (e) => {
        if (fin || active !== e.pointerId) return;
        const a = ang(e);
        if (a === null) return;
        if (lastA === null) {
          lastA = a;
          return;
        }
        let d = a - lastA;
        if (d > Math.PI) d -= 2 * Math.PI;
        if (d < -Math.PI) d += 2 * Math.PI;
        lastA = a;
        sum += d;
        pen.setAttribute('transform', `rotate(${((a * 180) / Math.PI).toFixed(1)})`);
        upd();
      });
      const up = (e) => {
        if (active === e.pointerId) {
          active = null;
          lastA = null;
        }
      };
      deck.addEventListener('pointerup', up);
      deck.addEventListener('pointercancel', up);
      return () => clearInterval(tick);
    };

    /* ---- MODAL SHEET + SHARE + STORY ---- */
    let cur = 0;
    let cleanupGame = null;
    let lastFocus = null;
    const stopGame = () => {
      if (cleanupGame) {
        try {
          cleanupGame();
        } catch {
          // ignore
        }
        cleanupGame = null;
      }
    };

    const openSheet = (title, sub) => {
      lastFocus = document.activeElement;
      pt.innerHTML = `${esc(title)}<span>${esc(sub)}</span>`;
      sheet.hidden = false;
      document.body.style.overflow = 'hidden';
      setTimeout(() => px.focus({ preventScroll: true }), 30);
    };
    const closeSheet = () => {
      stopGame();
      sheet.hidden = true;
      document.body.style.overflow = '';
      renderAll();
      const b = cur ? board.querySelector(`[data-d="${cur}"]`) : null;
      (b || lastFocus)?.focus?.({ preventScroll: true });
      cur = 0;
    };

    const shareUrl = () => `${window.location.origin}/advent`;
    const share = async (text, box) => {
      const url = shareUrl();
      const full = `${text} ${url}`;
      if (navigator.share) {
        try {
          await navigator.share({ text, url });
          return;
        } catch (e) {
          if (e && e.name === 'AbortError') return;
        }
      }
      try {
        await navigator.clipboard.writeText(full);
        toast('Kopéiert! Elo just nach apechen.');
      } catch {
        const targetBox = box || pb;
        targetBox.innerHTML = `<textarea class="copybox" readonly>${esc(full)}</textarea>`;
        const ta = targetBox.querySelector('textarea');
        ta?.focus();
        ta?.select();
        toast('Text markéiert: elo kopéieren.');
      }
    };

    const fmtCD = (ms) => {
      let rem = Math.max(0, ms);
      const dd = Math.floor(rem / 864e5);
      rem -= dd * 864e5;
      const hh = Math.floor(rem / 36e5);
      rem -= hh * 36e5;
      const mm = Math.floor(rem / 6e4);
      const ss = Math.floor((rem - mm * 6e4) / 1e3);
      const clock = [hh, mm, ss].map((v) => String(v).padStart(2, '0')).join(':');
      return dd > 0 ? `${dd} ${dd === 1 ? 'Dag' : 'Deeg'}, ${clock}` : clock;
    };

    const openDoor = (d) => {
      const wd = WD[new Date(Date.UTC(CONFIG.year, 11, d)).getUTCDay()];
      if (!isOpen(d)) {
        cur = d;
        openSheet(`Dier ${d}`, `${wd}, ${d}. Dezember ${CONFIG.year}`);
        const doorTargetUtc = Date.UTC(CONFIG.year, 11, d, 0, 0, 0) - 3600000; // 00:00 CET (Europe/Luxembourg)
        const preLaunchNote =
          curDay() === 0
            ? `De alex.lu Adventsfilm start eréischt den <strong>1. Dezember ${CONFIG.year}</strong>. `
            : '';
        pb.innerHTML = `<div class="iic is-locked">${ICON.lock}</div>
          <h2>Gedold — dës Dier ass nach zou!</h2>
          <p>${preLaunchNote}Dier <strong>#${d}</strong> geet eréischt <strong>${wd}, ${ART(d)} ${d}. Dezember ${CONFIG.year} um 00:00</strong> op.</p>
          <div class="adv-locked-cd">
            <span>Dës Dier geet op an</span>
            <strong id="advDoorCd">${esc(fmtCD(doorTargetUtc - Date.now()))}</strong>
          </div>
          <p style="font-size:13.5px;color:var(--adv-mute);margin-bottom:18px;">Komm ${ART(d)} ${d}. Dezember zréck fir d'Spill ze spillen an däin 35mm Bild ze entwéckelen (+${CONFIG.bonus} Pünktlech-Bonus um selwechten Dag).</p>
          <div class="acts"><button class="adv-btn wide" type="button" id="advLockedClose">Alles kloer · Zréck zum Film</button></div>`;
        pb.querySelector('#advLockedClose').onclick = closeSheet;
        pb.scrollTop = 0;
        const cdEl = pb.querySelector('#advDoorCd');
        const iv = setInterval(() => {
          const rem = doorTargetUtc - Date.now();
          if (rem <= 0) {
            clearInterval(iv);
            if (isOpen(d)) {
              intro();
              return;
            }
          }
          if (cdEl) cdEl.textContent = fmtCD(rem);
        }, 1000);
        cleanupGame = () => clearInterval(iv);
        return;
      }
      cur = d;
      openSheet(`Dier ${d}`, `${wd}, ${d}. Dezember`);
      intro();
    };

    const intro = () => {
      stopGame();
      const o = DAYS[cur - 1];
      const rec = S.doors[cur];
      const has = rec && rec.best != null;
      pb.innerHTML = `<div class="iic">${ICON[o.ic || o.t]}</div><h2>${esc(o.n)}</h2><p>${esc(o.s)}</p><ul class="rules">${o.r
        .map((x) => `<li>${esc(x)}</li>`)
        .join('')}</ul>${has ? `<p class="best">Däi Rekord: ${rec.best} Punkten</p>` : ''}<div class="acts"><button class="adv-btn wide" type="button" id="go">${has ? 'Nach eng Kéier' : "Lass geet's!"}</button></div>`;
      pb.querySelector('#go').onclick = play;
      pb.scrollTop = 0;
    };

    const play = () => {
      stopGame();
      const o = DAYS[cur - 1];
      pb.innerHTML = '<div id="stage"></div>';
      pb.scrollTop = 0;
      let ended = false;
      cleanupGame = ENG[o.t](pb.querySelector('#stage'), o.c, (pts, note) => {
        if (ended) return;
        ended = true;
        setTimeout(() => result(pts, note), 0);
      });
    };

    const result = (pts, note) => {
      stopGame();
      const d = cur;
      const o = DAYS[d - 1];
      const ic = ICON[o.ic || o.t];
      const r = record(d, pts);
      const tot = totals();
      const verdict =
        pts >= 95
          ? 'Perfekt! Legend vum Nuetsliewen.'
          : pts >= 75
            ? 'Staark gemaach!'
            : pts >= 50
              ? 'Gutt! Do ass nach Loft no uewen.'
              : 'Hoppla. Nach eng Kéier?';
      const kick = r.isNew ? 'Bild entwéckelt!' : r.better ? 'Neie Rekord!' : `Däi Rekord bleift ${r.prev}.`;
      const finale =
        d === 24 && tot.pics === 24
          ? `<div class="fact" style="text-align:left"><b>De Film ass voll!</b>All 24 Biller sinn entwéckelt: ${nf(tot.pts)} Punkten, Titel „${esc(rankOf(tot.pts))}“. Merci fir d'Matspillen!</div>`
          : '';
      pb.innerHTML = `<div class="res"><div class="bigframe${r.isNew ? ' dev' : ''}"><span class="l neg"><b class="num">${d}</b><i class="ic">${ic}</i></span><span class="l pos" style="background:${bokeh(d, 2.6)}"><b class="num">${d}</b><i class="ic">${ic}</i></span></div>
      <p class="kick">${esc(kick)}</p><p class="pts">+${pts}<small>Punkten</small></p>${r.bonus ? `<span class="bonus">+${r.bonus} Pünktlech-Bonus</span>` : ''}
      <p class="verdict">${verdict}</p><p class="note">${esc(note || '')}. Total: ${nf(tot.pts)} Punkten.</p>${finale}
      <div class="acts"><button class="adv-btn wide" type="button" id="rb">Zréck zum Film</button><button class="adv-btn ghost wide" type="button" id="ra">Nach eng Kéier</button><button class="adv-btn ghost wide" type="button" id="rs">Resultat deelen</button></div>
      <div id="cpy"></div></div>`;
      pb.querySelector('#rb').onclick = closeSheet;
      pb.querySelector('#ra').onclick = play;
      pb.querySelector('#rs').onclick = () =>
        share(`Ech hunn ${pts} Punkten op der Dier ${d} vum alex.lu Adventsfilm (${o.n}). Kriss du méi?`, pb.querySelector('#cpy'));
      pb.scrollTop = 0;
      renderTop();
    };

    const story = async () => {
      const { pts, pics } = totals();
      const W = 1080;
      const H = 1920;
      const cv = document.createElement('canvas');
      cv.width = W;
      cv.height = H;
      const x = cv.getContext('2d');
      x.fillStyle = '#111114';
      x.fillRect(0, 0, W, H);
      const g = x.createRadialGradient(0, 0, 0, 0, 0, 1200);
      g.addColorStop(0, 'rgba(224,30,36,.32)');
      g.addColorStop(1, 'rgba(224,30,36,0)');
      x.fillStyle = g;
      x.fillRect(0, 0, W, H);
      const perf = (y0, x0, x1) => {
        x.fillStyle = '#e9e5dc';
        for (let p = x0; p < x1; p += 46) x.fillRect(p, y0, 22, 12);
      };
      x.save();
      x.translate(W / 2, 230);
      x.rotate(-0.045);
      x.fillStyle = '#050506';
      x.fillRect(-760, -112, 1520, 224);
      perf(-100, -760, 760);
      perf(88, -760, 760);
      x.fillStyle = '#1b1b20';
      [-640, -470, 300, 470].forEach((fx) => {
        x.beginPath();
        x.roundRect ? x.roundRect(fx, -68, 150, 136, 10) : x.rect(fx, -68, 150, 136);
        x.fill();
      });
      x.fillStyle = '#fff';
      x.beginPath();
      x.roundRect ? x.roundRect(-290, -74, 560, 148, 12) : x.rect(-290, -74, 560, 148);
      x.fill();
      x.save();
      x.translate(-250, -48);
      x.scale(2.4, 2.4);
      x.fillStyle = '#E01E24';
      x.fill(new Path2D(TICKET_PATH));
      x.restore();
      x.fillStyle = '#111114';
      x.font = '700 112px "Space Grotesk", sans-serif';
      try {
        x.letterSpacing = '-7px';
      } catch {
        // ignore
      }
      x.textBaseline = 'middle';
      x.fillText('alex', -60, -4);
      try {
        x.letterSpacing = '0px';
      } catch {
        // ignore
      }
      x.restore();
      x.textBaseline = 'alphabetic';
      x.fillStyle = '#f5f3ee';
      x.font = '700 92px "Space Grotesk", sans-serif';
      x.fillText('Mäin Adventsfilm', 72, 500);
      x.fillStyle = '#e01e24';
      x.font = '700 38px "JetBrains Mono", monospace';
      x.fillText(`2026 · ${pics}/24 BILLER`, 76, 560);
      for (let s = 0; s < 6; s++) {
        const y = 620 + s * 142;
        x.save();
        x.translate(W / 2, y + 62);
        x.rotate(s % 2 ? 0.008 : -0.01);
        x.translate(-W / 2, -(y + 62));
        x.fillStyle = '#050506';
        x.fillRect(50, y, 980, 124);
        perf(y + 6, 62, 1020);
        perf(y + 106, 62, 1020);
        for (let k = 0; k < 4; k++) {
          const d = s * 4 + k + 1;
          const fx = 72 + k * 236;
          const fy = y + 24;
          const fw = 220;
          const fh = 76;
          x.save();
          x.beginPath();
          x.rect(fx, fy, fw, fh);
          x.clip();
          if (played(d)) {
            const b = bokehSpec(d);
            const lg = x.createLinearGradient(fx, fy, fx + fw, fy + fh);
            lg.addColorStop(0, `rgba(${b.p[0]},.35)`);
            lg.addColorStop(0.75, '#0a080e');
            x.fillStyle = lg;
            x.fillRect(fx, fy, fw, fh);
            b.c.forEach((o) => {
              const cx = fx + o.x * fw;
              const cy = fy + o.y * fh;
              const rad = o.rad * 2.2;
              const rg = x.createRadialGradient(cx, cy, 0, cx, cy, rad);
              rg.addColorStop(0, `rgba(${o.col},${o.a})`);
              rg.addColorStop(0.55, `rgba(${o.col},${o.a})`);
              rg.addColorStop(1, `rgba(${o.col},0)`);
              x.fillStyle = rg;
              x.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
            });
            x.fillStyle = '#f5f3ee';
          } else {
            x.fillStyle = isOpen(d) ? '#c27237' : '#0e0e12';
            x.fillRect(fx, fy, fw, fh);
            x.fillStyle = isOpen(d) ? '#3b1b07' : '#4a4a53';
          }
          x.font = '700 34px "JetBrains Mono", monospace';
          x.fillText(String(d), fx + 12, fy + 40);
          if (played(d)) {
            x.font = '700 26px "JetBrains Mono", monospace';
            x.textAlign = 'right';
            x.fillText(String(S.doors[d].best), fx + fw - 12, fy + fh - 12);
            x.textAlign = 'left';
          }
          x.restore();
        }
        x.restore();
      }
      x.fillStyle = '#f5f3ee';
      x.font = '700 200px "JetBrains Mono", monospace';
      x.fillText(nf(pts), 62, 1700);
      x.fillStyle = '#a6a29a';
      x.font = '500 44px "Space Grotesk", sans-serif';
      x.fillText('Punkten', 72, 1768);
      x.fillStyle = '#e01e24';
      x.font = '700 52px "Space Grotesk", sans-serif';
      x.fillText(rankOf(pts), 72, 1840);
      x.fillStyle = '#f5f3ee';
      x.font = '500 36px "Space Grotesk", sans-serif';
      x.textAlign = 'right';
      x.fillText('Spill mat op alex.lu', W - 72, 1840);
      x.textAlign = 'left';
      return cv;
    };

    const openStory = async () => {
      cur = 0;
      openSheet('Mäi Film', 'Als Bild fir deng Story');
      pb.innerHTML = '<p>Bild gëtt entwéckelt …</p>';
      const cv = await story();
      const url = cv.toDataURL('image/png');
      pb.innerHTML = `<img class="story" alt="Mäin alex.lu Adventsfilm als Bild" src="${url}"><p style="text-align:center">Dréck laang op d'Bild, fir et ze späicheren oder an denger Story ze deelen.</p><div class="acts" id="sa"></div>`;
      const sa = pb.querySelector('#sa');
      cv.toBlob((b) => {
        if (!b || !sa) return;
        const file = new File([b], 'alex-lu-adventsfilm.png', { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          sa.insertAdjacentHTML('beforeend', '<button class="adv-btn wide" type="button" id="sf">Bild deelen</button>');
          sa.querySelector('#sf').onclick = async () => {
            try {
              await navigator.share({ files: [file], text: 'Mäin alex.lu Adventsfilm' });
            } catch {
              // user cancelled
            }
          };
        }
        sa.insertAdjacentHTML('beforeend', `<a class="adv-btn ghost wide" download="alex-lu-adventsfilm.png" href="${url}">Bild eroflueden</a>`);
      }, 'image/png');
    };

    const onBoardClick = (e) => {
      const b = e.target.closest('.adv-door');
      if (b) openDoor(+b.dataset.d);
    };
    const onTodayClick = (e) => {
      const b = e.target.closest('[data-open]');
      if (b) openDoor(+b.dataset.open);
    };
    const onSheetBackdrop = (e) => {
      if (e.target === sheet) closeSheet();
    };
    const onEsc = (e) => {
      if (e.key === 'Escape' && !sheet.hidden) closeSheet();
    };

    let resetArmed = false;
    let resetTimer = null;
    const onReset = () => {
      if (!resetArmed) {
        resetArmed = true;
        resetBtn.textContent = 'Sécher? Nach eng Kéier drécken';
        resetTimer = setTimeout(() => {
          resetArmed = false;
          resetBtn.textContent = 'Spillstand zrécksetzen';
        }, 4000);
        return;
      }
      resetArmed = false;
      clearTimeout(resetTimer);
      S = { v: 1, doors: {} };
      save();
      resetBtn.textContent = 'Spillstand zrécksetzen';
      renderAll();
      toast('Zréckgesat. De Film ass erëm eidel.');
    };

    const onShareClick = () => {
      const { pts, pics } = totals();
      share(`Mäin alex.lu Adventsfilm: ${pics}/24 Biller, ${nf(pts)} Punkten, Titel „${rankOf(pts)}“. Kriss du méi?`, null);
    };

    board.addEventListener('click', onBoardClick);
    todayBox.addEventListener('click', onTodayClick);
    px.addEventListener('click', closeSheet);
    sheet.addEventListener('click', onSheetBackdrop);
    document.addEventListener('keydown', onEsc);
    storyBtn.addEventListener('click', openStory);
    shareBtn.addEventListener('click', onShareClick);
    resetBtn.addEventListener('click', onReset);

    let lastDay = curDay();
    const dayPoll = setInterval(() => {
      const c = curDay();
      if (c !== lastDay) {
        lastDay = c;
        if (sheet.hidden) renderAll();
      }
    }, 30000);

    load();
    renderAll();

    return () => {
      stopGame();
      clearInterval(cdTimer);
      clearInterval(dayPoll);
      clearTimeout(resetTimer);
      document.body.style.overflow = '';
      board.removeEventListener('click', onBoardClick);
      todayBox.removeEventListener('click', onTodayClick);
      px.removeEventListener('click', closeSheet);
      sheet.removeEventListener('click', onSheetBackdrop);
      document.removeEventListener('keydown', onEsc);
      storyBtn.removeEventListener('click', openStory);
      shareBtn.removeEventListener('click', onShareClick);
      resetBtn.removeEventListener('click', onReset);
    };
  }, []);

  return (
    <div className="ax-adv-shell">
      <div className="ax-adv-subnav">
        <button type="button" className="ax-btn ax-btn-outline ax-btn-sm" onClick={onBack}>
          <ArrowLeft size={13} /> Zréck op Home
        </button>
        <span className="mono" style={{ fontSize: 11, fontWeight: 700, color: 'var(--ink-muted)', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
          <Film size={12} style={{ verticalAlign: '-2px', marginRight: 5 }} />
          alex.lu Adventsfilm 2026
        </span>
      </div>

      <div ref={rootRef} className="ax-adv-root">
        <div className="ax-adv-wrap">
          <div className="ax-adv-main">
            <section className="ax-adv-side">
              <div className="o1">
                <div className="ax-adv-kicker">
                  <span>35mm Adventskalenner · 1.–24. Dezember</span>
                </div>
                <h1>24 Biller bis Chrëschtdag.</h1>
                <p className="adv-lead">
                  All Dag geet eng nei Dier op, mat engem klenge Spill dohannert. Spill, sammel Punkten an entwéckel däin Adventsfilm.
                </p>
                <div id="advTodayBox" />
              </div>

              <div className="o3">
                <div className="adv-stats" aria-live="polite">
                  <div className="adv-stat">
                    <b id="advSPts">0</b>
                    <span>Punkten</span>
                  </div>
                  <div className="adv-stat">
                    <b id="advSPics">0/24</b>
                    <span>Biller</span>
                  </div>
                  <div className="adv-stat">
                    <b id="advSStr">0 Deeg</b>
                    <span>Serie</span>
                  </div>
                </div>
                <p className="adv-rank" id="advRank">
                  Däin Titel: <b>Knipser</b>
                </p>
              </div>

              <ul className="adv-how o4">
                <li>Vum 1. bis 24. Dezember geet all Dag eng Dier op.</li>
                <li>Dohannert waart e Spill vun 30 Sekonne bis 2 Minutten.</li>
                <li>Dat bescht Resultat zielt. Spills de um selwechten Dag, kriss de 20 Bonuspunkten.</li>
                <li>Verpasst? Al Dieren kanns de ëmmer nach nospillen.</li>
              </ul>
            </section>

            <section className="o2" aria-labelledby="advBh">
              <div className="adv-bhead">
                <h2 id="advBh">Däi Film</h2>
                <span id="advBsub">0 vu 24 entwéckelt</span>
              </div>
              <div className="adv-board" id="advBoard" />
              <div className="adv-share">
                <button className="adv-btn ghost" id="advStoryBtn" type="button">
                  Mäi Film als Bild
                </button>
                <button className="adv-btn ghost" id="advShareBtn" type="button">
                  Film deelen
                </button>
              </div>
            </section>
          </div>

          <footer className="ax-adv-footer">
            <span>alex.lu Adventsfilm 2026 · Däi Spillstand bleift lokal an dësem Browser gespäichert.</span>
            <button className="ax-adv-linkbtn" id="advResetBtn" type="button">
              Spillstand zrécksetzen
            </button>
          </footer>
        </div>
      </div>

      {typeof document !== 'undefined' &&
        createPortal(
          <div ref={sheetRef} className="ax-adv-sheet" role="dialog" aria-modal="true" aria-labelledby="advPt" hidden>
            <div className="adv-panel">
              <div className="ph">
                <div className="pt" id="advPt" />
                <button className="x" id="advPx" type="button" aria-label="Zoumaachen" />
              </div>
              <div className="pb" id="advPb" />
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
