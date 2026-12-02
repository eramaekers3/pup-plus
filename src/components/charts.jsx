// Small hand-drawn SVG charts.
import { shortDate, fromKey } from '../lib/dates.js';

export function WeightChart({ weights }) {
  const pts = [...weights].sort((a, b) => a.date.localeCompare(b.date));
  if (pts.length < 2) return null;
  const W = 320;
  const H = 120;
  const P = 8;
  const t0 = fromKey(pts[0].date).getTime();
  const t1 = fromKey(pts[pts.length - 1].date).getTime();
  const lo = Math.min(...pts.map((p) => p.lbs));
  const hi = Math.max(...pts.map((p) => p.lbs));
  const x = (d) => P + ((fromKey(d).getTime() - t0) / Math.max(1, t1 - t0)) * (W - P * 2);
  const y = (v) => H - P - ((v - lo) / Math.max(0.1, hi - lo)) * (H - P * 2 - 14);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(p.lbs).toFixed(1)}`).join('');
  const area = `${line}L${x(pts[pts.length - 1].date).toFixed(1)},${H}L${x(pts[0].date).toFixed(1)},${H}Z`;
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H + 16}`} role="img" aria-label="Weight over time">
      <defs>
        <linearGradient id="wfill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--paw)" stopOpacity="0.35" />
          <stop offset="1" stopColor="var(--paw)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#wfill)" />
      <path d={line} fill="none" stroke="var(--paw)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {pts.map((p) => (
        <circle key={p.id} cx={x(p.date)} cy={y(p.lbs)} r="3.2" fill="var(--surface)" stroke="var(--paw)" strokeWidth="2" />
      ))}
      <text x={P} y={H + 14} className="axis">{shortDate(pts[0].date)}</text>
      <text x={W - P} y={H + 14} className="axis" textAnchor="end">{shortDate(pts[pts.length - 1].date)}</text>
    </svg>
  );
}

/** Vertical bars. values: [{ label, value, sub? }] */
export function Bars({ values, height = 110, unit = "", highlight, labelEvery = 1, tone }) {
  const max = Math.max(1, ...values.map((v) => v.value));
  return (
    <div className={`bars${tone ? ` ${tone}` : ""}`} style={{ height }}>
      {values.map((v, i) => (
        <div key={i} className={`bar${highlight === i ? ' hi' : ''}`} title={`${v.label}: ${v.value}${unit}`}>
          <span className="bar-fill" style={{ height: `${(v.value / max) * 100}%` }}>
            {v.value > 0 && values.length <= 14 ? <em>{Math.round(v.value)}</em> : null}
          </span>
          <small>{i % labelEvery === 0 ? v.label : ''}</small>
        </div>
      ))}
    </div>
  );
}

/** Horizontal bars: [{ label, value }] */
export function HBars({ values, unit = '' }) {
  const max = Math.max(1, ...values.map((v) => v.value));
  return (
    <div className="hbars">
      {values.map((v) => (
        <div key={v.label} className="hbar">
          <span className="hbar-label">{v.label}</span>
          <span className="hbar-track">
            <span className="hbar-fill" style={{ width: `${(v.value / max) * 100}%` }} />
          </span>
          <b>
            {v.value}
            {unit}
          </b>
        </div>
      ))}
    </div>
  );
}
