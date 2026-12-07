import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const evDir = path.join(root, 'public', 'assets', 'events');
const avDir = path.join(root, 'public', 'assets', 'avatars');

const scenes = {
  'atelier-live.svg': {
    bg1: '#0a1638', bg2: '#2d0c4e', accent: '#ff9933', accent2: '#3e8eff',
    title: 'DEN ATELIER', sub: 'HOLLERICH · LIVE &amp; ELECTRO', time: '00:50',
    beams: true, crowd: true
  },
  'pub-clausen.svg': {
    bg1: '#2b160a', bg2: '#5c2810', accent: '#ffbb44', accent2: '#ff6622',
    title: 'RIVES DE CLAUSEN', sub: 'PUB &amp; AFTERWORK SHOTS', time: '22:30',
    crowd: true, glasses: true
  },
  'summer-bal.svg': {
    bg1: '#0b2244', bg2: '#1a4a7a', accent: '#ff9933', accent2: '#ff3388',
    title: 'IECHTERNACH BAL', sub: 'GROUSSE FESTZELT · OSTEN', time: '23:45',
    beams: true, crowd: true, stars: true
  },
  'dj-electro.svg': {
    bg1: '#14062b', bg2: '#3a0a5e', accent: '#00e5ff', accent2: '#ff2a9d',
    title: 'VINYL SESSION', sub: 'DJ CHAREL · ELECTRO / HOUSE', time: '01:45',
    beams: true, deck: true
  },
  'vip-lounge.svg': {
    bg1: '#2a0826', bg2: '#6b1256', accent: '#ffb84d', accent2: '#ff4da6',
    title: 'VIP VELVET LOUNGE', sub: 'WHITE CLUB · STADT', time: '02:40',
    bokeh: true, crowd: true
  },
  'kufa-esch.svg': {
    bg1: '#0e1118', bg2: '#29102c', accent: '#ff3b3b', accent2: '#ff9933',
    title: 'KULTURFABRIK ESCH', sub: 'MINETT DRUM &amp; BASS', time: '01:55',
    beams: true, crowd: true
  },
  'mosel-openair.svg': {
    bg1: '#091a3a', bg2: '#4a1b54', accent: '#ff8844', accent2: '#44ddff',
    title: 'STAUSEI OPEN AIR', sub: 'SUNSET LAKE SESSIONS', time: '21:15',
    water: true, stars: true, crowd: true
  }
};

for (const [file, s] of Object.entries(scenes)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 540">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${s.bg1}"/>
      <stop offset="100%" stop-color="${s.bg2}"/>
    </linearGradient>
    <radialGradient id="glow1" cx="25%" cy="30%" r="55%">
      <stop offset="0%" stop-color="${s.accent}" stop-opacity="0.55"/>
      <stop offset="100%" stop-color="${s.accent}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glow2" cx="78%" cy="28%" r="55%">
      <stop offset="0%" stop-color="${s.accent2}" stop-opacity="0.5"/>
      <stop offset="100%" stop-color="${s.accent2}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="flash" cx="50%" cy="60%" r="48%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="800" height="540" fill="url(#bg)"/>
  <rect width="800" height="540" fill="url(#glow1)"/>
  <rect width="800" height="540" fill="url(#glow2)"/>
  ${s.beams ? `<polygon points="140,0 260,0 520,540 310,540" fill="${s.accent}" opacity="0.16"/>
  <polygon points="560,0 680,0 440,540 240,540" fill="${s.accent2}" opacity="0.16"/>
  <polygon points="370,0 430,0 740,540 540,540" fill="#ffffff" opacity="0.08"/>` : ''}
  ${s.stars ? `<g fill="#fff" opacity="0.7">
    <circle cx="90" cy="70" r="2"/><circle cx="190" cy="45" r="1.5"/><circle cx="310" cy="80" r="2.2"/>
    <circle cx="480" cy="55" r="1.8"/><circle cx="630" cy="75" r="2"/><circle cx="720" cy="40" r="1.5"/>
    <circle cx="250" cy="130" r="1.5"/><circle cx="560" cy="120" r="2"/>
  </g>` : ''}
  ${s.bokeh ? `<g opacity="0.35">
    <circle cx="130" cy="130" r="42" fill="${s.accent}"/><circle cx="210" cy="200" r="26" fill="${s.accent2}"/>
    <circle cx="640" cy="140" r="55" fill="${s.accent2}"/><circle cx="580" cy="220" r="30" fill="${s.accent}"/>
    <circle cx="410" cy="110" r="34" fill="#fff"/>
  </g>` : ''}
  ${s.water ? `<rect x="0" y="340" width="800" height="200" fill="#07142b" opacity="0.72"/>
  <ellipse cx="400" cy="340" rx="260" ry="18" fill="${s.accent}" opacity="0.4"/>
  <ellipse cx="400" cy="370" rx="180" ry="10" fill="${s.accent2}" opacity="0.35"/>` : ''}
  ${s.deck ? `<g>
    <rect x="120" y="245" width="560" height="215" rx="14" fill="#121622" stroke="${s.accent}" stroke-width="2" opacity="0.95"/>
    <circle cx="250" cy="352" r="72" fill="#07090f" stroke="#445" stroke-width="4"/>
    <circle cx="250" cy="352" r="24" fill="${s.accent2}"/><circle cx="250" cy="352" r="5" fill="#fff"/>
    <circle cx="550" cy="352" r="72" fill="#07090f" stroke="#445" stroke-width="4"/>
    <circle cx="550" cy="352" r="24" fill="${s.accent}"/><circle cx="550" cy="352" r="5" fill="#fff"/>
    <rect x="360" y="282" width="80" height="140" rx="6" fill="#1c2233"/>
    <rect x="375" y="308" width="12" height="75" rx="3" fill="#334"/>
    <rect x="413" y="308" width="12" height="75" rx="3" fill="#334"/>
    <rect x="372" y="338" width="18" height="10" fill="${s.accent}"/>
    <rect x="410" y="322" width="18" height="10" fill="${s.accent2}"/>
  </g>` : ''}
  ${s.glasses ? `<g opacity="0.9" transform="translate(270,195)">
    <polygon points="40,0 100,0 85,95 55,95" fill="${s.accent}" opacity="0.72" stroke="#fff" stroke-width="3"/>
    <rect x="67" y="95" width="6" height="55" fill="#fff"/><ellipse cx="70" cy="150" rx="28" ry="6" fill="#fff"/>
    <polygon points="145,15 205,15 190,110 160,110" fill="${s.accent2}" opacity="0.75" stroke="#fff" stroke-width="3"/>
    <rect x="172" y="110" width="6" height="50" fill="#fff"/><ellipse cx="175" cy="160" rx="28" ry="6" fill="#fff"/>
  </g>` : ''}
  ${s.crowd ? `<g fill="#05070e" opacity="0.88">
    <circle cx="85" cy="395" r="34"/><path d="M30,540 Q85,420 140,540 Z"/>
    <circle cx="195" cy="375" r="38"/><path d="M130,540 Q195,410 260,540 Z"/>
    <circle cx="310" cy="390" r="35"/><path d="M245,540 Q310,420 375,540 Z"/>
    <circle cx="425" cy="368" r="40"/><path d="M355,540 Q425,405 495,540 Z"/>
    <circle cx="545" cy="385" r="36"/><path d="M480,540 Q545,415 610,540 Z"/>
    <circle cx="665" cy="372" r="38"/><path d="M595,540 Q665,408 735,540 Z"/>
    <path d="M165,370 L145,270 M225,365 L255,260 M395,360 L375,245 M455,360 L485,250 M635,365 L615,265" stroke="#05070e" stroke-width="16" stroke-linecap="round"/>
  </g>` : ''}
  <rect width="800" height="540" fill="url(#flash)"/>
  <g opacity="0.92">
    <rect x="22" y="20" width="130" height="26" rx="4" fill="#002c7e" opacity="0.88"/>
    <text x="34" y="38" font-family="Helvetica,Arial,sans-serif" font-size="13" font-weight="bold" fill="#ffffff">alex.lu</text>
    <text x="95" y="38" font-family="monospace" font-size="12" fill="#ff9933">${s.time}</text>
  </g>
  <rect x="0" y="465" width="800" height="75" fill="#000" opacity="0.52"/>
  <text x="28" y="502" font-family="Helvetica,Arial,sans-serif" font-size="24" font-weight="bold" fill="#ffffff" letter-spacing="1">${s.title}</text>
  <text x="28" y="524" font-family="Helvetica,Arial,sans-serif" font-size="12" fill="#ffbb66" letter-spacing="2">${s.sub}</text>
</svg>`;
  fs.writeFileSync(path.join(evDir, file), svg);
}

const avatars = [
  { file: 'avatar-3.svg', c1: '#1a0a3a', c2: '#00a8cc', skin: '#e8bea0', hair: '#1d1d26', accent: '#ff9933', headphones: true },
  { file: 'avatar-4.svg', c1: '#3a0d3c', c2: '#ff6699', skin: '#f3cfb6', hair: '#e8c266', accent: '#ffd166', female: true },
  { file: 'avatar-5.svg', c1: '#0a224a', c2: '#2d5ea8', skin: '#e5b898', hair: '#3b2b20', accent: '#ff9933', cam: true },
  { file: 'avatar-6.svg', c1: '#2b082e', c2: '#9b1d7a', skin: '#f1c7ae', hair: '#18141c', accent: '#00e5ff', female: true }
];

for (const a of avatars) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">
  <defs>
    <linearGradient id="abg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${a.c1}"/>
      <stop offset="100%" stop-color="${a.c2}"/>
    </linearGradient>
  </defs>
  <rect width="240" height="240" fill="url(#abg)"/>
  <circle cx="48" cy="54" r="28" fill="${a.accent}" opacity="0.25"/>
  <circle cx="196" cy="72" r="36" fill="#fff" opacity="0.14"/>
  ${a.female ? `<ellipse cx="120" cy="112" rx="58" ry="66" fill="${a.hair}"/>` : ''}
  <path d="M48,240 Q56,166 120,166 Q184,166 192,240 Z" fill="#151b2c"/>
  <rect x="104" y="138" width="32" height="36" rx="12" fill="${a.skin}"/>
  <ellipse cx="120" cy="104" rx="44" ry="52" fill="${a.skin}"/>
  <path d="M74,98 Q82,46 120,46 Q158,46 166,98 Q146,72 120,74 Q94,72 74,98 Z" fill="${a.hair}"/>
  <circle cx="104" cy="102" r="4" fill="#1d1d24"/><circle cx="136" cy="102" r="4" fill="#1d1d24"/>
  <path d="M106,125 Q120,136 134,125" fill="none" stroke="#8c4a3c" stroke-width="3.5" stroke-linecap="round"/>
  ${a.headphones ? `<path d="M70,104 A50,52 0 0 1 170,104" fill="none" stroke="${a.accent}" stroke-width="8"/>
  <rect x="62" y="90" width="16" height="32" rx="6" fill="#111" stroke="${a.accent}" stroke-width="2"/>
  <rect x="162" y="90" width="16" height="32" rx="6" fill="#111" stroke="${a.accent}" stroke-width="2"/>` : ''}
  ${a.cam ? `<rect x="84" y="178" width="72" height="44" rx="8" fill="#222834" stroke="${a.accent}" stroke-width="2"/>
  <circle cx="120" cy="200" r="15" fill="#0b111c" stroke="#88a" stroke-width="3"/>
  <circle cx="120" cy="200" r="6" fill="${a.accent}" opacity="0.7"/>` : ''}
</svg>`;
  fs.writeFileSync(path.join(avDir, a.file), svg);
}
console.log('Generated all SVG scenes & avatars');
