// When he'll likely need to go out next, counted from pee trips (the main timer is since his last pee). Mirrors pup_potty_plan in supabase/potty_reminders.sql
// (the reminders come from there), so the Today page and the notifications agree:
//   · the usual gap between trips around this time of day (±90 min), skipping gaps a nap reset
//   · how long after eating he usually goes, if he's eaten since his last trip
//   · how long after waking he usually goes, if he's woken since (not just after a trip)
// The earliest wins.
import { list } from './store.js';

const MIN = 60000;
const DAY = 86400000;
const median = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const ms = (iso) => new Date(iso).getTime();
const minOfDay = (t) => {
  const d = new Date(t);
  return d.getHours() * 60 + d.getMinutes();
};

/** { due: Date, reason: 'gap'|'meal'|'wake', gap, last, mealDelay, wakeDelay } or null. */
export function pottyPlan(at = Date.now()) {
  const from = at - 14 * DAY;
  const trips = list('potty').filter((p) => p.pee).map((p) => ms(p.at)).filter((t) => t <= at && t >= from).sort((a, b) => a - b);
  const lastAll = list('potty').filter((p) => p.pee).map((p) => ms(p.at)).filter((t) => t <= at);
  if (!lastAll.length) return null;
  const last = Math.max(...lastAll);
  const wakes = list('sleep').filter((s) => s.end).map((s) => ms(s.end)).filter((t) => t <= at);
  const meals = list('meal').map((m) => ms(m.at)).filter((t) => t <= at);

  // Usual gap, around now.
  const now = minOfDay(at);
  const gaps = [];
  for (let i = 1; i < trips.length; i++) {
    const t = trips[i - 1];
    const nt = trips[i];
    const g = (nt - t) / MIN;
    if (g < 15 || g > 360) continue;
    if (wakes.some((w) => w > t && w < nt)) continue;
    const d = Math.abs(minOfDay(t) - now);
    gaps.push({ g, near: Math.min(d, 1440 - d) <= 90 });
  }
  let gap = null;
  let gapFrom = 'time';
  const near = gaps.filter((x) => x.near).map((x) => x.g);
  if (near.length >= 6) gap = median(near);
  else {
    gapFrom = 'all';
    const allGaps = [];
    for (let i = 1; i < trips.length; i++) {
      const g = (trips[i] - trips[i - 1]) / MIN;
      if (g >= 15 && g <= 360) allGaps.push(g);
    }
    if (allGaps.length >= 4) gap = median(allGaps);
    else {
      gap = 90;
      gapFrom = 'default';
    }
  }
  gap = clamp(gap, 30, 240);

  // After eating / after waking.
  const after = (starts, within, inclusive) =>
    starts
      .filter((t) => t >= from)
      .map((t) => {
        const n = trips.find((p) => (inclusive ? p >= t : p > t) && p < t + within);
        return n == null ? null : (n - t) / MIN;
      })
      .filter((x) => x != null);
  const md = after(meals, 120 * MIN, false);
  const mealDelay = md.length >= 4 ? clamp(median(md), 10, 60) : 30;
  const wd = after(wakes, 60 * MIN, true);
  const wakeDelay = wd.length >= 4 ? clamp(median(wd) + 5, 8, 20) : 10;

  const meal = meals.filter((t) => t > last).sort((a, b) => b - a)[0];
  const wake = wakes.filter((t) => t > last + 15 * MIN).sort((a, b) => b - a)[0];

  let due = last + Math.round(gap) * MIN;
  let reason = 'gap';
  if (meal && meal + Math.round(mealDelay) * MIN < due) {
    due = meal + Math.round(mealDelay) * MIN;
    reason = 'meal';
  }
  if (wake && wake + Math.round(wakeDelay) * MIN < due) {
    due = wake + Math.round(wakeDelay) * MIN;
    reason = 'wake';
  }
  return { due: new Date(due), reason, gap: Math.round(gap), gapFrom, last: new Date(last), mealDelay: Math.round(mealDelay), wakeDelay: Math.round(wakeDelay) };
}

/** A few words on why: "after eating", "after waking up". */
export const reasonWords = (r) => (r === 'meal' ? 'after eating' : r === 'wake' ? 'after waking up' : '');
