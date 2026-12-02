// The pup+ mark: a paw print with a white plus cut out of the main pad. Each piece has its own
// soft drop shadow, like the lifestyle+ heart.

export const DEFAULT_PAW = '#ffb45c';

export function pawSVG(color = DEFAULT_PAW, { size = 100, id = 'p' } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
  <defs>
    <filter id="${id}s" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="3" stdDeviation="2.6" flood-color="#000" flood-opacity="0.45"/></filter>
    <filter id="${id}t" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="1.5" stdDeviation="1.4" flood-color="#000" flood-opacity="0.3"/></filter>
    <mask id="${id}m"><rect width="100" height="100" fill="#fff"/><path d="M50 56v20M40 66h20" stroke="#000" stroke-width="10.5" stroke-linecap="round"/></mask>
  </defs>
  <g fill="${color}" filter="url(#${id}s)">
    <ellipse cx="22" cy="40" rx="9.5" ry="12" transform="rotate(-24 22 40)"/>
    <ellipse cx="38.5" cy="22" rx="10" ry="13"  transform="rotate(-8 38.5 22)"/>
    <ellipse cx="61.5" cy="22" rx="10" ry="13" transform="rotate(8 61.5 22)"/>
    <ellipse cx="78" cy="40" rx="9.5" ry="12" transform="rotate(24 78 40)"/>
  </g>
  <g filter="url(#${id}s)">
    <path mask="url(#${id}m)" fill="${color}" d="M50 44c-9 0-15 9-21.5 18.5C23 70.5 24 84 36.5 84c5.6 0 8.6-2.6 13.5-2.6s7.9 2.6 13.5 2.6C76 84 77 70.5 71.5 62.5 65 53 59 44 50 44Z"/>
  </g>
  <path d="M50 56v20M40 66h20" stroke="#fff" stroke-width="6.5" stroke-linecap="round" filter="url(#${id}t)"/>
</svg>`;
}
