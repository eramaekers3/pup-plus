// Small hand-drawn SVG charts.
import { shortDate, fromKey } from '../lib/dates.js';
import { shareAt } from '../growth.js';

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

/** Weigh-ins against the expected growth curve, from 8 weeks to 18 months. */
export function GrowthChart({ weights, birthday, est }) {
  if (!est || !birthday) return null;
  const W = 320;
  const H = 130;
  const P = 10;
  const maxW = 78;
  const top = est.high * 1.04;
  const x = (weeks) => P + (Math.min(maxW, Math.max(0, weeks - 8)) / (maxW - 8)) * (W - P * 2);
  const y = (lbs) => H - P - (lbs / top) * (H - P * 2);
  const curve = (adult) => {
    let d = '';
    for (let w = 8; w <= maxW; w += 2) d += `${w === 8 ? 'M' : 'L'}${x(w).toFixed(1)},${y(adult * shareAt(w)).toFixed(1)}`;
    return d;
  };
  let band = '';
  for (let w = 8; w <= maxW; w += 2) band += `${w === 8 ? 'M' : 'L'}${x(w).toFixed(1)},${y(est.high * shareAt(w)).toFixed(1)}`;
  for (let w = maxW; w >= 8; w -= 2) band += `L${x(w).toFixed(1)},${y(est.low * shareAt(w)).toFixed(1)}`;
  const pts = weights.map((w) => ({ ...w, weeks: (fromKey(w.date) - fromKey(birthday)) / 604800000 })).filter((w) => w.weeks >= 0);
  const nowWeeks = (Date.now() - fromKey(birthday)) / 604800000;
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H + 16}`} role="img" aria-label="Growth toward adult weight">
      <path d={`${band}Z`} fill="var(--paw)" opacity="0.12" />
      <path d={curve(est.adult)} fill="none" stroke="var(--paw)" strokeWidth="2" strokeDasharray="5 5" opacity="0.8" />
      <line x1={P} x2={W - P} y1={y(est.adult)} y2={y(est.adult)} stroke="var(--muted)" strokeDasharray="2 4" opacity="0.6" />
      <text x={W - P} y={y(est.adult) - 5} className="axis" textAnchor="end">~{Math.round(est.adult)} lb grown</text>
      {nowWeeks >= 8 && nowWeeks <= maxW && <line x1={x(nowWeeks)} x2={x(nowWeeks)} y1={P} y2={H - P} stroke="var(--ink)" strokeOpacity="0.25" />}
      {pts.map((p) => (
        <circle key={p.id} cx={x(p.weeks)} cy={y(p.lbs)} r="3.4" fill="var(--paw)" stroke="var(--surface)" strokeWidth="1.5" />
      ))}
      <text x={P} y={H + 14} className="axis">8 wks</text>
      <text x={x(26)} y={H + 14} className="axis" textAnchor="middle">6 mo</text>
      <text x={x(52)} y={H + 14} className="axis" textAnchor="middle">1 yr</text>
      <text x={W - P} y={H + 14} className="axis" textAnchor="end">18 mo</text>
    </svg>
  );
}
