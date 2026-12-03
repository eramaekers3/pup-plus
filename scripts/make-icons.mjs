// Rebuilds public/icons from the glass paw in src/lib/logo.js (same tile and glass as lifestyle+).
// Run with `npm run icons`; the PNGs are committed so the build doesn't need this.
import { writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import { pawSVG, DEFAULT_PAW } from '../src/lib/logo.js';

const svg = pawSVG(DEFAULT_PAW, { bg: true, id: 'ico' });
for (const [name, size] of [
  ['apple-touch-icon.png', 180],
  ['favicon-64.png', 64],
  ['icon-192.png', 192],
  ['icon-512.png', 512],
  ['icon-maskable-512.png', 512],
]) {
  writeFileSync(`public/icons/${name}`, new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng());
  console.log('wrote', name);
}
