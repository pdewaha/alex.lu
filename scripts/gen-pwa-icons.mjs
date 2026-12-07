import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const root = path.resolve(import.meta.dirname, '..');
const outDir = path.join(root, 'public', 'icons');
fs.mkdirSync(outDir, { recursive: true });

const iconSvg = fs.readFileSync(path.join(root, 'resources', 'icon-only.svg'));

// Maskable variant: keeps the full-bleed porcelain background edge-to-edge while scaling the
// crimson arrow + "alex" lockup cleanly inside the central 78% adaptive safe zone.
const maskableSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="bgM" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ffffff" />
      <stop offset="100%" stop-color="#f0f0f5" />
    </linearGradient>
    <linearGradient id="crimM" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ff3339" />
      <stop offset="100%" stop-color="#cc1218" />
    </linearGradient>
  </defs>
  <rect width="1024" height="1024" fill="url(#bgM)" />
  <g transform="translate(113 113) scale(0.78)">
    <g transform="translate(216 218) scale(9.4)">
      <path d="M7.5 6.5 H24.5 C27.8 6.5 29.8 8.3 31.6 11.4 L33.2 14.1 C34.6 16.4 37.8 16.4 38.7 13.8 L39.2 12.2 C40.5 8.1 45.2 6.6 48.6 9.3 L60.3 18.6 C62.1 20.0 62.1 22.0 60.3 23.4 L48.6 32.7 C45.2 35.4 40.5 33.9 39.2 29.8 L38.7 28.2 C37.8 25.6 34.6 25.6 33.2 27.9 L31.6 30.6 C29.8 33.7 27.8 35.5 24.5 35.5 H7.5 C3.4 35.5 1.2 31.2 3.1 27.6 L5.2 23.6 C6.1 22.0 6.1 20.0 5.2 18.4 L3.1 14.4 C1.2 10.8 3.4 6.5 7.5 6.5 Z" fill="url(#crimM)" />
    </g>
    <text x="512" y="792" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="242" letter-spacing="-11" fill="#15151a">alex</text>
  </g>
</svg>`);

const badgeSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">
  <g transform="translate(10 23) scale(1.2)">
    <path d="M7.5 6.5 H24.5 C27.8 6.5 29.8 8.3 31.6 11.4 L33.2 14.1 C34.6 16.4 37.8 16.4 38.7 13.8 L39.2 12.2 C40.5 8.1 45.2 6.6 48.6 9.3 L60.3 18.6 C62.1 20.0 62.1 22.0 60.3 23.4 L48.6 32.7 C45.2 35.4 40.5 33.9 39.2 29.8 L38.7 28.2 C37.8 25.6 34.6 25.6 33.2 27.9 L31.6 30.6 C29.8 33.7 27.8 35.5 24.5 35.5 H7.5 C3.4 35.5 1.2 31.2 3.1 27.6 L5.2 23.6 C6.1 22.0 6.1 20.0 5.2 18.4 L3.1 14.4 C1.2 10.8 3.4 6.5 7.5 6.5 Z" fill="#ffffff" />
  </g>
</svg>`);

await Promise.all([
  sharp(iconSvg).resize(192, 192).png().toFile(path.join(outDir, 'icon-192.png')),
  sharp(iconSvg).resize(512, 512).png().toFile(path.join(outDir, 'icon-512.png')),
  sharp(maskableSvg).resize(512, 512).png().toFile(path.join(outDir, 'icon-maskable-512.png')),
  sharp(iconSvg).resize(180, 180).png().toFile(path.join(outDir, 'apple-touch-icon.png')),
  sharp(iconSvg).resize(64, 64).png().toFile(path.join(outDir, 'favicon-64.png')),
  sharp(badgeSvg).resize(96, 96).png().toFile(path.join(outDir, 'badge-96.png'))
]);

console.log('Generated Porcelain Minimal PWA icons in', outDir);
