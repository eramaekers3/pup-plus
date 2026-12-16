import { Icon } from './ui.jsx';
import { eventsOn } from '../model.js';
import { ago, clock, dayKey, dur } from '../lib/dates.js';

const STRIPES = 72; // 20 minutes each
const HOURS = ['12a', '3a', '6a', '9a', '12p', '3p', '6p', '9p'];

/**
 * Time since his last potty, against how long he usually goes. Mist draws it as a filling pill over
 * today as colored stripes; Glow draws it as an arc that fills. The other "time since" tiles sit below.
 */
export default function TodayHero({ skin, now, last, gap, next, children }) {
  const ms = last ? now - new Date(last.at).getTime() : null;
  const done = ms != null && gap ? ms / (gap * 60000) : null;
  const left = gap && ms != null ? Math.round(gap - ms / 60000) : null;
  const big = ms != null ? ago(ms) : 'No trips yet';
  const usual = gap ? `Usually every ${dur(gap)}` : 'Log a few trips to see his timing';
  const nextLine = left == null ? usual : left > 0 ? `Next around ${clock(next.toISOString())}` : 'Probably time to go out';
  const sub = last ? 'since his last potty' : 'Tap a button when he goes';

  return (
    <>
      {skin === 'glow' ? (
        <section className="hero-glow" aria-label="Last potty">
          <Arc p={Math.max(0, Math.min(1, done || 0))} />
          <div className="hg-text">
            <b>{big}</b>
            <span>{sub}</span>
            <small>{left == null ? usual : `${usual} · ${left > 0 ? nextLine.toLowerCase() : 'probably time'}`}</small>
          </div>
        </section>
      ) : (
        <section className="card hero-mist" aria-label="Last potty">
          <div className="hm-top"><span>Last potty</span><span>{usual}</span></div>
          <div className="hm-title">{big}{last && <small> ago</small>}</div>
          {done != null && (
            <div className={`hm-pill${left > 0 ? '' : ' full'}`}>
              <i style={{ width: left > 0 ? `${Math.max(14, Math.min(56, done * 100))}%` : '100%' }}>{left > 0 ? <Icon name="drop" size={17} /> : nextLine}</i>
              {left > 0 && <><b aria-hidden="true" /><span>{nextLine}</span></>}
            </div>
          )}
          <DayStripes now={now} />
        </section>
      )}
      {children}
    </>
  );
}

// How tall each kind of thing stands, and its color. Earlier ones win when two share a stripe.
const KINDS = [
  [(e) => e.kind === 'potty' && e.r.inside, 92, 'var(--bad)'],
  [(e) => e.kind === 'potty' && e.r.poop, 88, 'var(--poop)'],
  [(e) => e.kind === 'potty', 78, 'var(--pee)'],
  [(e) => e.kind === 'meal', 66, 'var(--paw)'],
  [(e) => e.kind === 'walk', 56, 'var(--good)'],
  [(e) => e.kind === 'sleep', 34, 'var(--sleep)'],
];

/** Today from midnight to midnight: potty, meals, walks and sleep. */
function DayStripes({ now }) {
  const today = dayKey();
  const start = new Date(`${today}T00:00:00`).getTime();
  const step = 86400000 / STRIPES;
  const events = eventsOn(today).map((e) => {
    const a = new Date(e.at).getTime();
    return { ...e, a, b: e.r.start ? (e.r.end ? new Date(e.r.end).getTime() : now) : a };
  });
  // Sleep that started before midnight belongs to yesterday, but it still covers this morning.
  const stripes = Array.from({ length: STRIPES }, (_, i) => {
    const from = start + i * step;
    const here = events.filter((e) => e.a < from + step && e.b >= from);
    const k = KINDS.find(([test]) => here.some(test));
    return k ? { h: k[1] + Math.sin(i / 2.1) * 4, c: k[2] } : { h: 9 };
  });
  return (
    <>
      <div className="hm-day" aria-hidden="true">
        {stripes.map((s, i) => <i key={i} className={s.c ? '' : 'open'} style={{ height: `${s.h}%`, '--c': s.c }} />)}
        <b className="hm-now" style={{ left: `${((now - start) / 86400000) * 100}%` }} />
      </div>
      <div className="hm-hours" aria-hidden="true">{HOURS.map((h) => <span key={h}>{h}</span>)}</div>
    </>
  );
}

// A slice of a circle of radius 210, 350 wide.
const ARC = 'M6 116A210 210 0 0 1 356 116';
const HALF = Math.asin(175 / 210);
function Arc({ p }) {
  const a = -HALF + p * 2 * HALF;
  const x = 181 + 226 * Math.sin(a);
  const y = 116 + 210 * Math.cos(HALF) - 226 * Math.cos(a);
  return (
    <svg viewBox="0 -14 362 136" aria-hidden="true">
      <path d={ARC} className="hg-track" />
      <path d={ARC} className="hg-fill" pathLength="100" strokeDasharray={`${p * 100} 200`} />
      {p > 0 && <path d="M-7 -6H7L0 6Z" className="hg-tip" transform={`translate(${x} ${y}) rotate(${(a * 180) / Math.PI})`} />}
    </svg>
  );
}
