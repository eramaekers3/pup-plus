// Draws the pup+ icons: a paw on dark glass, with a white plus cut into the main pad.
// Run with `npm run icons`; the PNGs are committed so the build doesn't need this.
import { writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import { pawSVG } from '../src/lib/logo.js';

function icon(size, { pad = 0.17, round = false } = {}) {
  const inner = size * (1 - pad * 2);
  const off = size * pad;
  const paw = pawSVG('#ffb45c', { size: inner, id: 'i' }).replace('<svg ', `<svg x="${off}" y="${off}" `);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#34332f"/><stop offset="1" stop-color="#151513"/></linearGradient>
    <radialGradient id="sheen" cx="0.3" cy="0.12" r="0.9"><stop offset="0" stop-color="#ffffff" stop-opacity="0.16"/><stop offset="0.5" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="${size}" height="${size}" rx="${round ? size * 0.22 : 0}" fill="url(#bg)"/>
  <rect width="${size}" height="${size}" rx="${round ? size * 0.22 : 0}" fill="url(#sheen)"/>
  ${paw}
</svg>`;
}

const out = (name, svg, size) => writeFileSync(`public/icons/${name}`, new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng());
out('apple-touch-icon.png', icon(180), 180);
out('icon-192.png', icon(192), 192);
out('icon-512.png', icon(512), 512);
out('icon-maskable-512.png', icon(512, { pad: 0.26 }), 512);
out('favicon-64.png', icon(64, { pad: 0.12, round: true }), 64);
console.log('icons written');
