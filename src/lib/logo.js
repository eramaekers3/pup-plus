// The pup+ mark: a glass paw with a white glass plus cut into its main pad, each with a soft drop
// shadow. Same recipe and colors as the lifestyle+ heart, so it sits with the other dark
// Liquid Glass icons on the home screen.

export const DEFAULT_PAW = '#c8c8cc'; // glass, same as lifestyle+

// The paw is drawn in a 100 box and placed into the 1024 icon box.
const PAW_BOX = 'translate(152 175) scale(7.2)';
const PAW = [
  '<ellipse cx="22" cy="40" rx="9.5" ry="12" transform="rotate(-24 22 40)"/>',
  '<ellipse cx="38.5" cy="22" rx="10" ry="13" transform="rotate(-8 38.5 22)"/>',
  '<ellipse cx="61.5" cy="22" rx="10" ry="13" transform="rotate(8 61.5 22)"/>',
  '<ellipse cx="78" cy="40" rx="9.5" ry="12" transform="rotate(24 78 40)"/>',
  '<path d="M50 44c-9 0-15 9-21.5 18.5C23 70.5 24 84 36.5 84c5.6 0 8.6-2.6 13.5-2.6s7.9 2.6 13.5 2.6C76 84 77 70.5 71.5 62.5 65 53 59 44 50 44Z"/>',
].join('');
// Same plus as lifestyle+, moved onto the lower right of the main pad.
const PLUS = 'M720 530h36v102h102v36h-102v102h-36v-102h-102v-36h102z';
const PLUS_AT = 'translate(-56 66)';

/**
 * SVG markup for the mark.
 *   bg:   true for app icons (full near-black tile); false for the in-app logo
 *   size: pixel size for the in-app logo (default: fills its box)
 */
export function pawSVG(color = DEFAULT_PAW, { size, id = 'p', bg = false } = {}) {
  const c = /^#[0-9a-f]{6}$/i.test(color || '') ? color : DEFAULT_PAW;
  const view = bg ? '0 0 1024 1024' : '200 170 640 680';
  const paw = (attrs) => `<g transform="${PAW_BOX}" ${attrs}>${PAW}</g>`;
  const plus = (width, attrs, extra = '') => `<path d="${PLUS}" transform="${PLUS_AT}${extra}" stroke-width="${width}" stroke-linejoin="round" ${attrs}/>`;
  const dims = size ? `width="${size}" height="${size}"` : 'width="100%" height="100%"';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}" ${dims}>
  <defs>
    <linearGradient id="${id}-tile" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b0b0c"/><stop offset="1" stop-color="#000"/></linearGradient>
    <linearGradient id="${id}-tileRim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".14"/><stop offset=".25" stop-color="#fff" stop-opacity=".04"/><stop offset=".8" stop-color="#fff" stop-opacity=".02"/><stop offset="1" stop-color="#fff" stop-opacity=".08"/></linearGradient>
    <linearGradient id="${id}-shade" gradientUnits="userSpaceOnUse" x1="300" y1="200" x2="600" y2="800"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset=".45" stop-color="#000" stop-opacity=".1"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></linearGradient>
    <linearGradient id="${id}-sheen" gradientUnits="userSpaceOnUse" x1="0" y1="200" x2="0" y2="800"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".3" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <linearGradient id="${id}-plus" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="#f6f6f8"/><stop offset="1" stop-color="#cdcdd2"/></linearGradient>
    <mask id="${id}-cut" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024">
      <rect width="1024" height="1024" fill="#fff"/>
      ${plus(120, 'fill="#000" stroke="#000"')}
    </mask>
    <clipPath id="${id}-pc"><g transform="${PAW_BOX}">${PAW}</g></clipPath>
    <filter id="${id}-shadow" x="-30%" y="-30%" width="160%" height="170%">
      <feGaussianBlur in="SourceAlpha" stdDeviation="18"/><feOffset dy="16" result="b"/>
      <feFlood flood-color="#000" flood-opacity=".6"/><feComposite in2="b" operator="in" result="s"/>
      <feMerge><feMergeNode in="s"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
    <filter id="${id}-soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2"/></filter>
  </defs>
  ${bg ? `<rect width="1024" height="1024" fill="url(#${id}-tile)"/><rect x="6" y="6" width="1012" height="1012" rx="226" fill="none" stroke="url(#${id}-tileRim)" stroke-width="12"/>` : ''}
  <g filter="url(#${id}-shadow)"><g mask="url(#${id}-cut)">
    ${paw(`fill="${c}" opacity=".85"`)}
    <g clip-path="url(#${id}-pc)">
      <rect width="1024" height="1024" fill="url(#${id}-shade)"/>
      <rect width="1024" height="1024" fill="url(#${id}-sheen)"/>
      ${paw(`fill="none" stroke="#000" stroke-opacity=".3" stroke-width="6" filter="url(#${id}-soft)"`)}
      ${paw(`fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="1.7"`)}
    </g>
  </g></g>
  <g filter="url(#${id}-shadow)">
    ${plus(60, 'fill="#fff" stroke="#fff"')}
    ${plus(46, `fill="url(#${id}-plus)" stroke="url(#${id}-plus)"`, ' translate(0 4)')}
  </g>
</svg>`;
}
