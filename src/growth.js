// A rough adult-weight estimate for a large doodle, from his weigh-ins and age.
// Large-breed puppies reach a fairly predictable share of their adult weight by age; each
// weigh-in after 8 weeks gives an estimate, and later weigh-ins count more.
import { daysBetween, addDays, dayKey } from './lib/dates.js';

// [age in weeks, share of adult weight]
const CURVE = [
  [0, 0.02], [8, 0.17], [10, 0.22], [12, 0.27], [14, 0.32], [16, 0.37], [20, 0.46], [24, 0.55],
  [28, 0.62], [32, 0.69], [36, 0.75], [40, 0.8], [44, 0.85], [52, 0.91], [60, 0.95], [70, 0.98], [78, 1],
];
export function shareAt(weeks) {
  if (weeks >= 78) return 1;
  for (let i = 1; i < CURVE.length; i++) {
    const [w1, s1] = CURVE[i];
    const [w0, s0] = CURVE[i - 1];
    if (weeks <= w1) return s0 + ((weeks - w0) / (w1 - w0)) * (s1 - s0);
  }
  return 1;
}

/** { adult, low, high, from: number of weigh-ins used } or null without a birthday / usable weigh-ins. */
export function adultEstimate(weights, birthday) {
  if (!birthday) return null;
  const usable = weights
    .map((w) => ({ ...w, weeks: daysBetween(birthday, w.date) / 7 }))
    .filter((w) => w.weeks >= 8 && w.lbs > 0)
    .sort((a, b) => a.weeks - b.weeks);
  if (!usable.length) return null;
  let sum = 0;
  let wsum = 0;
  usable.forEach((w, i) => {
    const weight = 1 + i; // newer weigh-ins count more
    sum += (w.lbs / shareAt(w.weeks)) * weight;
    wsum += weight;
  });
  const adult = sum / wsum;
  // Less certain when he's young; narrows as he grows.
  const latestWeeks = usable[usable.length - 1].weeks;
  const spread = latestWeeks < 16 ? 0.18 : latestWeeks < 26 ? 0.12 : latestWeeks < 40 ? 0.08 : 0.05;
  return { adult, low: adult * (1 - spread), high: adult * (1 + spread), from: usable.length, latestWeeks };
}

/** Expected weight on a given day for that adult estimate. */
export const expectedOn = (birthday, adult, date = dayKey()) => adult * shareAt(daysBetween(birthday, date) / 7);
export const dayAtWeeks = (birthday, weeks) => addDays(birthday, Math.round(weeks * 7));
