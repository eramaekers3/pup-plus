import { Icon } from './ui.jsx';
import { list } from '../store.js';
import { ago, clock, dayKey, dur } from '../lib/dates.js';

const DAY = 86400000;
const dayStart = () => new Date(`${dayKey()}T00:00:00`).getTime();

/**
 * The top of the Today page in Mist and Glow: how long since his last potty and his last poop, when he'll
 * likely need to go, today's trips on one timeline, and the potty buttons (passed in as children).
 * It stays plain on purpose: the only colors are yellow for pee, brown for poop and red for an accident.
 */
export default function TodayHero({ skin, now, last, gap, next, children }) {
  const ms = last ? now - new Date(last.at).getTime() : null;
  const left = gap && ms != null ? Math.round(gap - ms / 60000) : null;
  const big = ms != null ? ago(ms) : 'No trips yet';
  const when = left == null ? (last ? 'Log a few more to see his timing' : 'Tap a button when he goes') : left > 0 ? `Next around ${clock(next.toISOString())}` : 'Probably time to go out';
  const label = last ? 'Since his last potty' : 'Last potty';
  const usual = gap ? `Usually every ${dur(gap)}` : null;
  const all = list('potty');
  const trips = all.filter((p) => dayKey(p.at) === dayKey()).sort((a, b) => a.at.localeCompare(b.at)).map((p) => ({ ...p, f: (new Date(p.at).getTime() - dayStart()) / DAY }));
  const lastPoop = all.filter((p) => p.poop).reduce((a, b) => (a && a.at > b.at ? a : b), null);
  const poop = lastPoop && (
    <div className="poop-since">
      <i><Icon name="poop" size={16} /></i>
      <b>{ago(now - new Date(lastPoop.at).getTime())}</b>
      <span>since his last poop</span>
    </div>
  );
  const at = (now - dayStart()) / DAY;
  return skin === 'glow' ? (
    <section className="hero-dial" aria-label="Last potty">
      <div className="hd-face">
        <Dial trips={trips} now={at} next={left > 0 ? (next.getTime() - dayStart()) / DAY : null} />
        <div className="hd-text">
          <span>{label}</span>
          <b className={last ? '' : 'long'}>{big}</b>
          <span>{when}</span>
          {usual && <small>{usual.toLowerCase()}</small>}
          {poop}
        </div>
      </div>
      {children}
    </section>
  ) : (
    <section className="card hero-fill" aria-label="Last potty">
      <div className="hf-top">{label}</div>
      <div className={`hf-big${last ? '' : ' long'}`}>{big}</div>
      <div className="hf-row">
        <div className="hf-when"><b>{when}</b>{usual && <span>{usual}</span>}</div>
        {poop}
      </div>
      <div className="lane" role="img" aria-label={`Today: ${trips.map((t) => `${what(t)} ${clock(t.at)}`).join(', ') || 'no trips yet'}`}>
        <u style={{ width: `${at * 100}%` }} />
        {trips.map((t) => (
          <span key={t.id} className={`trip${t.inside ? ' inside' : ''}`} style={{ left: `${t.f * 100}%` }}>
            {t.pee && <i className="t-pee"><Icon name="drop" size={13} /></i>}
            {t.poop && <i className="t-poop"><Icon name="poop" size={14} /></i>}
          </span>
        ))}
        <b style={{ left: `${at * 100}%` }} />
      </div>
      <div className="hf-hours" aria-hidden="true">{['12a', '6a', '12p', '6p'].map((h) => <span key={h}>{h}</span>)}</div>
      {children}
    </section>
  );
}

const what = (t) => `${t.pee && t.poop ? 'pee and poop' : t.poop ? 'poop' : 'pee'}${t.inside ? ' inside' : ''}`;

// The dial: midnight at the bottom, noon at the top, like the sun.
const C = 170;
const R = 144;
const pt = (f, r) => {
  const a = f * 2 * Math.PI;
  return [C - r * Math.sin(a), C + r * Math.cos(a)].map((v) => +v.toFixed(1));
};
const arc = (a, b) => `M${pt(a, R)}A${R} ${R} 0 ${b - a > 0.5 ? 1 : 0} 1 ${pt(b, R)}`;

function Dial({ trips, now, next }) {
  const hand = [pt(now, R - 20), pt(now, R + 20)];
  // A trip with both sits across the ring: pee outside, poop inside.
  const marks = trips.flatMap((t) => [t.pee && { t, kind: 'pee', icon: 'drop', r: t.poop ? R + 12 : R }, t.poop && { t, kind: 'poop', icon: 'poop', r: t.pee ? R - 12 : R }].filter(Boolean));
  return (
    <svg viewBox="0 0 340 340" className="dial" role="img" aria-label={`Today: ${trips.map((t) => `${what(t)} ${clock(t.at)}`).join(', ') || 'no trips yet'}`}>
      <circle cx={C} cy={C} r={R} className="dl-track" />
      <path d={arc(0.0001, Math.max(0.001, now))} className="dl-past" />
      {next != null && next < 1 && <path d={arc(now, next)} className="dl-next" />}
      <line x1={hand[0][0]} y1={hand[0][1]} x2={hand[1][0]} y2={hand[1][1]} className="dl-now" />
      {marks.map(({ t, kind, icon, r }) => {
        const [x, y] = pt(t.f, r);
        return (
          <g key={kind + t.id} transform={`translate(${x} ${y})`} className={`dl-mark t-${kind}${t.inside ? ' inside' : ''}`}>
            <circle r="12.5" />
            <g transform="translate(-8 -8)"><Icon name={icon} size={16} /></g>
          </g>
        );
      })}
      {[['12a', 0], ['6a', 0.25], ['12p', 0.5], ['6p', 0.75]].map(([h, f]) => {
        const [x, y] = pt(f, 108);
        return <text key={h} x={x} y={y + 4} className="dl-h">{h}</text>;
      })}
    </svg>
  );
}

/** Pee, poop, both: one tap each. */
export function PottyButtons({ off, onLog }) {
  const all = [
    { id: 'pee', name: 'Pee', icons: ['drop'], log: { pee: true } },
    { id: 'poop', name: 'Poop', icons: ['poop'], log: { poop: true } },
    { id: 'both', name: 'Both', icons: ['drop', 'poop'], log: { pee: true, poop: true } },
  ].filter((b) => !off[b.id]);
  if (!all.length) return null;
  return (
    <div className="potty-row">
      {all.map((b) => (
        <button key={b.id} className={`pr-${b.id}`} onClick={() => onLog(b.log)}>
          <span className="pr-ic">{b.icons.map((n) => <Icon key={n} name={n} size={b.icons.length > 1 ? 18 : 22} />)}</span>
          {b.name}
        </button>
      ))}
    </div>
  );
}
