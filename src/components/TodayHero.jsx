import { Icon } from './ui.jsx';
import { eventsOn } from '../model.js';
import { list } from '../store.js';
import { ago, clock, dayKey, dur } from '../lib/dates.js';

const DAY = 86400000;

/**
 * The top of the Today page in Mist and Glow: how long since his last potty, when he'll likely need to go,
 * and the potty buttons (passed in as children). Mist is a bright card with today as stripes; Glow is a 24-hour dial.
 */
export default function TodayHero({ skin, now, last, gap, next, children }) {
  const ms = last ? now - new Date(last.at).getTime() : null;
  const left = gap && ms != null ? Math.round(gap - ms / 60000) : null;
  const big = ms != null ? ago(ms) : 'No trips yet';
  const when = left == null ? (last ? 'Log a few more to see his timing' : 'Tap a button when he goes') : left > 0 ? `Next around ${clock(next.toISOString())}` : 'Probably time to go out';
  const marks = todayMarks(now);
  return skin === 'glow' ? (
    <section className="hero-dial" aria-label="Last potty">
      <Dial marks={marks} now={now} next={left > 0 ? next.getTime() : null} />
      <div className="hd-text">
        <span>{last ? 'Since his last potty' : 'Last potty'}</span>
        <b className={last ? '' : 'long'}>{big}</b>
        <span className={left != null && left <= 0 ? 'due' : ''}>{when}</span>
        {gap && <small>usually every {dur(gap)}</small>}
      </div>
      {children}
    </section>
  ) : (
    <section className="hero-fill" aria-label="Last potty">
      <div className="hf-top">
        <span>{last ? 'Since his last potty' : 'Last potty'}</span>
        {gap && <span>Usually every {dur(gap)}</span>}
      </div>
      <div className={`hf-big${last ? '' : ' long'}`}>{big}</div>
      <div className="hf-when">{when}</div>
      <Stripes marks={marks} now={now} />
      {children}
    </section>
  );
}

// Each kind of thing: its stripe height and its color. Earlier ones win when two share a stripe.
const KINDS = [
  { id: 'inside', is: (e) => e.kind === 'potty' && e.r.inside, h: 100, c: 'var(--k-bad)' },
  { id: 'poop', is: (e) => e.kind === 'potty' && e.r.poop, h: 96, c: 'var(--k-poop)' },
  { id: 'pee', is: (e) => e.kind === 'potty', h: 82, c: 'var(--k-pee)' },
  { id: 'meal', is: (e) => e.kind === 'meal', h: 64, c: 'var(--paw)' },
  { id: 'walk', is: (e) => e.kind === 'walk', h: 52, c: 'var(--k-walk)' },
  { id: 'sleep', is: (e) => e.kind === 'sleep', h: 30, c: 'var(--k-sleep)' },
];

/** What happened today, as fractions of the day: [{ kind, a, b }]. Last night's sleep counts from midnight. */
function todayMarks(now) {
  const start = new Date(`${dayKey()}T00:00:00`).getTime();
  const overnight = list('sleep').filter((s) => new Date(s.start).getTime() < start && (!s.end || new Date(s.end).getTime() > start)).map((r) => ({ kind: 'sleep', r, at: r.start }));
  return [...eventsOn(dayKey()), ...overnight]
    .map((e) => {
      const kind = KINDS.find((k) => k.is(e));
      if (!kind) return null;
      const a = new Date(e.at).getTime();
      const b = e.r.start ? (e.r.end ? new Date(e.r.end).getTime() : now) : a;
      return { kind, a: Math.max(0, (a - start) / DAY), b: Math.min(1, (b - start) / DAY) };
    })
    .filter(Boolean);
}
const nowAt = (now) => (now - new Date(`${dayKey()}T00:00:00`).getTime()) / DAY;

const STRIPES = 72; // 20 minutes each
function Stripes({ marks, now }) {
  return (
    <div className="hf-day" aria-hidden="true">
      <div className="hf-bars">
        {Array.from({ length: STRIPES }, (_, i) => {
          const here = marks.filter((m) => m.a < (i + 1) / STRIPES && m.b >= i / STRIPES).map((m) => m.kind);
          const k = KINDS.find((x) => here.includes(x));
          return <i key={i} className={k ? k.id : ''} style={{ height: `${k ? k.h : 8}%` }} />;
        })}
        <b style={{ left: `${nowAt(now) * 100}%` }} />
      </div>
      <div className="hf-hours">{['12a', '6a', '12p', '6p'].map((h) => <span key={h}>{h}</span>)}</div>
    </div>
  );
}

// The dial: midnight at the bottom, noon at the top, like the sun.
const C = 170;
const R = 138;
const pt = (f, r) => {
  const a = f * 2 * Math.PI;
  return [C - r * Math.sin(a), C + r * Math.cos(a)].map((v) => v.toFixed(1));
};
const arc = (a, b, r = R) => `M${pt(a, r)}A${r} ${r} 0 ${b - a > 0.5 ? 1 : 0} 1 ${pt(b, r)}`;

function Dial({ marks, now, next }) {
  const t = nowAt(now);
  const spans = marks.filter((m) => m.b - m.a > 0.004);
  const dots = marks.filter((m) => m.b - m.a <= 0.004);
  const nextAt = next ? nowAt(next) : null;
  return (
    <svg viewBox="0 0 340 340" className="dial" aria-hidden="true">
      <circle cx={C} cy={C} r={R} className="dl-track" />
      <path d={arc(0.0001, Math.max(0.001, t))} className="dl-past" />
      {Array.from({ length: 24 }, (_, i) => {
        const [x1, y1] = pt(i / 24, R - 19);
        const [x2, y2] = pt(i / 24, R - (i % 6 ? 23 : 28));
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className="dl-tick" />;
      })}
      {spans.map((m, i) => <path key={i} d={arc(m.a, m.b)} className="dl-span" style={{ stroke: m.kind.c }} />)}
      {dots.map((m, i) => {
        const [x, y] = pt(m.a, R);
        return <circle key={i} cx={x} cy={y} r="6.5" className="dl-dot" style={{ fill: m.kind.c }} />;
      })}
      {nextAt != null && nextAt < 1 && (
        <>
          <path d={arc(t, nextAt, R + 18)} className="dl-next" />
          <circle cx={pt(nextAt, R + 18)[0]} cy={pt(nextAt, R + 18)[1]} r="5" className="dl-next-dot" />
        </>
      )}
      <line x1={pt(t, R - 15)[0]} y1={pt(t, R - 15)[1]} x2={pt(t, R + 15)[0]} y2={pt(t, R + 15)[1]} className="dl-now" />
      <text x={C} y="12" className="dl-h">noon</text>
      <text x="4" y={C + 4} className="dl-h" textAnchor="start">6a</text>
      <text x="336" y={C + 4} className="dl-h" style={{ textAnchor: 'end' }}>6p</text>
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
