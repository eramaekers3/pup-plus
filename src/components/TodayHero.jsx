import { Icon } from './ui.jsx';
import { list } from '../store.js';
import { ago, clock, dayKey, dayLabel, dur } from '../lib/dates.js';

const DAY = 86400000;
const dayStart = () => new Date(`${dayKey()}T00:00:00`).getTime();

/**
 * The top of the Today page in Mist and Glow: how long since his last potty, when he'll likely need to go,
 * today's pee and poop times, and the potty buttons (passed in as children). It stays plain on purpose:
 * the only colors are yellow for pee, brown for poop and red for an accident.
 */
export default function TodayHero({ skin, now, last, gap, next, children }) {
  const ms = last ? now - new Date(last.at).getTime() : null;
  const left = gap && ms != null ? Math.round(gap - ms / 60000) : null;
  const big = ms != null ? ago(ms) : 'No trips yet';
  const when = left == null ? (last ? 'Log a few more to see his timing' : 'Tap a button when he goes') : left > 0 ? `Next around ${clock(next.toISOString())}` : 'Probably time to go out';
  const label = last ? 'Since his last potty' : 'Last potty';
  const kinds = [trips('pee', 'Pee', 'drop', now), trips('poop', 'Poop', 'poop', now)];
  const at = (now - dayStart()) / DAY;
  return skin === 'glow' ? (
    <section className="hero-dial" aria-label="Last potty">
      <div className="hd-face">
        <Dial kinds={kinds} now={at} next={left > 0 ? (next.getTime() - dayStart()) / DAY : null} />
        <div className="hd-text">
          <span>{label}</span>
          <b className={last ? '' : 'long'}>{big}</b>
          <span className={left != null && left <= 0 ? 'due' : ''}>{when}</span>
          {gap && <small>usually every {dur(gap)}</small>}
        </div>
      </div>
      <div className="card pt-box">{kinds.map((k) => <Times key={k.id} k={k} />)}</div>
      {children}
    </section>
  ) : (
    <section className="card hero-fill" aria-label="Last potty">
      <div className="hf-top">
        <span>{label}</span>
        {gap && <span>Usually every {dur(gap)}</span>}
      </div>
      <div className={`hf-big${last ? '' : ' long'}`}>{big}</div>
      <div className="hf-when">{when}</div>
      <div className="hf-lanes">
        {kinds.map((k) => (
          <div key={k.id}>
            <Times k={k} />
            <div className={`lane ln-${k.id}`} aria-hidden="true">
              {k.today.map((t) => <i key={t.id} className={t.inside ? 'inside' : ''} style={{ left: `${t.f * 100}%` }} />)}
              <b style={{ left: `${at * 100}%` }} />
            </div>
          </div>
        ))}
        <div className="hf-hours" aria-hidden="true">{['12a', '6a', '12p', '6p'].map((h) => <span key={h}>{h}</span>)}</div>
      </div>
      {children}
    </section>
  );
}

/** One kind's trips: today's (newest first, with f = how far through the day), and the last one ever. */
function trips(id, name, icon, now) {
  const all = list('potty').filter((p) => p[id]).sort((a, b) => b.at.localeCompare(a.at));
  const start = dayStart();
  const today = all.filter((p) => dayKey(p.at) === dayKey()).map((p) => ({ id: p.id, at: p.at, inside: p.inside, f: (new Date(p.at).getTime() - start) / DAY }));
  return { id, name, icon, today, last: all[0], since: all[0] ? ago(now - new Date(all[0].at).getTime()) : null };
}

/** "Pee · 1h 14m ago" and every time today. */
function Times({ k }) {
  return (
    <div className={`pt pt-${k.id}`}>
      <span className="pt-name"><i><Icon name={k.icon} size={17} /></i>{k.name}</span>
      <ul aria-label={`${k.name} today`}>
        {k.today.map((t) => <li key={t.id} className={t.inside ? 'inside' : ''}>{clock(t.at)}</li>)}
        {!k.today.length && <li className="none">{k.last ? `None today · last ${dayLabel(dayKey(k.last.at)).toLowerCase()} ${clock(k.last.at)}` : 'None yet'}</li>}
      </ul>
    </div>
  );
}

// The dial: midnight at the bottom, noon at the top, like the sun. Pee is the outer ring, poop the inner one.
const C = 170;
const RING = { pee: 146, poop: 118 };
const pt = (f, r) => {
  const a = f * 2 * Math.PI;
  return [C - r * Math.sin(a), C + r * Math.cos(a)].map((v) => +v.toFixed(1));
};
const arc = (a, b, r) => `M${pt(a, r)}A${r} ${r} 0 ${b - a > 0.5 ? 1 : 0} 1 ${pt(b, r)}`;

function Dial({ kinds, now, next }) {
  const hand = [pt(now, RING.poop - 14), pt(now, RING.pee + 14)];
  return (
    <svg viewBox="0 0 340 340" className="dial" aria-hidden="true">
      {kinds.map((k) => (
        <g key={k.id} className={`dl-${k.id}`}>
          <circle cx={C} cy={C} r={RING[k.id]} className="dl-track" />
          <path d={arc(0.0001, Math.max(0.001, now), RING[k.id])} className="dl-past" />
        </g>
      ))}
      {next != null && next < 1 && <path d={arc(now, next, RING.pee)} className="dl-next" />}
      <line x1={hand[0][0]} y1={hand[0][1]} x2={hand[1][0]} y2={hand[1][1]} className="dl-now" />
      {kinds.map((k) => k.today.map((t) => {
        const [x, y] = pt(t.f, RING[k.id]);
        return <circle key={k.id + t.id} cx={x} cy={y} r="10" className={`dl-dot dd-${k.id}${t.inside ? ' inside' : ''}`} />;
      }))}
      {[['12a', 0], ['6a', 0.25], ['12p', 0.5], ['6p', 0.75]].map(([h, f]) => {
        const [x, y] = pt(f, 92);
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
