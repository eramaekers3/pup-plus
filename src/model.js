// What pup+ keeps, and the small helpers every screen uses.
//
// Record kinds:
//   profile   { birthday, breed, homeDate, photoPath }            (id = household id)
//   potty     { at, pee, poop, signaled }
//   meal      { at, mealId?, amount?, note? }
//   treat     { at, note? }
//   water     { at }
//   walk      { start, end?, note? }      end missing = walk in progress (both phones see it)
//   mealplan  { label, time 'HH:MM', amount, order, active }
//   careitem  { name, type, everyDays, nextDate?, note?, order }
//   carelog   { itemId, at, note? }
//   weight    { date, lbs, note? }
//   photo     { path, w, h, caption?, at, weekly?, week? }
//   first     { title, date, note?, photoPath? }
//   behavior  { at, type, note?, worked?, level 1–3 }
// Every record also has `by` (who logged it) and `created`.

import { put, patch, list, get, remove, restore } from './store.js';
import { getSession, myName, pupName } from './session.js';
import { pingPartner } from './lib/push.js';
import { dayKey, addDays, clock, daysBetween, toMin, dur } from './lib/dates.js';
import { toast } from './components/toast.js';
import { seedTraining } from './training.js';

export const now = () => new Date().toISOString();
const hid = () => getSession().household && getSession().household.id;
export const profile = () => get(hid()) || {};
export const saveProfile = (changes) => put('profile', { ...profile(), ...changes, id: hid() });

/* ---------- Logging (with Undo and a ping to the other phone) ---------- */

function logged(rec, label, ping, action, also) {
  toast(label, { undo: () => remove(rec.id), id: rec.id, action, when: rec.at ? { id: rec.id, key: 'at', also } : undefined });
  if (ping) pingPartner(`${myName()} ${ping[0]}`, ping[1]);
  return rec;
}

export function logPotty({ pee, poop, signaled = false, at = now() }) {
  const what = pee && poop ? 'Pee + poop' : pee ? 'Pee' : 'Poop';
  const rec = put('potty', { at, pee: !!pee, poop: !!poop, signaled });
  // One tap logs it; the toast offers "He signaled" for bell/door training.
  const action = signaled ? null : { label: 'Signaled', done: `${what} · signaled`, run: () => patch(rec.id, { signaled: true }) };
  return logged(rec, what, [`took ${pupName()} out`, `${what} · ${clock(at, false)}`], action);
}

export function nextMeal(date = dayKey()) {
  const plan = mealPlan();
  const fed = mealsOn(date);
  return plan.find((m) => !fed.some((f) => f.mealId === m.id)) || null;
}
export function logMeal({ mealId, at = now(), amount } = {}) {
  const m = mealId ? get(mealId) : nextMeal();
  const rec = put('meal', { at, mealId: m ? m.id : undefined, amount: amount || (m && m.amount) || '' });
  const label = m ? m.label : 'Meal';
  return logged(rec, `${label} logged`, [`fed ${pupName()}`, `${label}${m && m.amount ? ` · ${m.amount}` : ''}`]);
}
/* ---------- Crate ----------
   crate { at, ease: 'easy'|'coaxed'|'fought', whine: 0–3, timed?, out?, away? }
   at = went in. Timed ones (logged since the crate timer) also have `out` when he came out
   (missing = in the crate right now, both phones see it) and `away` = nobody was home. */
export const CRATE_EASE = [
  { id: 'easy', name: 'Went right in', short: 'right in' },
  { id: 'coaxed', name: 'Needed coaxing', short: 'coaxed' },
  { id: 'fought', name: 'Fought it', short: 'fought it' },
];
export const CRATE_WHINE = [
  { id: 0, name: 'None', long: 'No whining' },
  { id: 1, name: 'A little', long: 'Whined a little' },
  { id: 2, name: 'Some', long: 'Whined some' },
  { id: 3, name: 'A lot', long: 'Whined a lot' },
];
const easeOf = (c) => CRATE_EASE.find((e) => e.id === c.ease) || CRATE_EASE[0];
/** Minutes in the crate (to now if he's still in). Null for old entries that weren't timed. */
export const crateMinutes = (c) => (c.timed ? Math.max(0, ((c.out ? new Date(c.out) : new Date()) - new Date(c.at)) / 60000) : null);
export const crateLabel = (c) => {
  if (c.timed && !c.out) return 'In the crate';
  if (c.timed) return `Crate · ${dur(crateMinutes(c))}`;
  return `Crate · ${easeOf(c).short}`;
};
export const whineLabel = (w) => (CRATE_WHINE.find((x) => x.id === (w || 0)) || CRATE_WHINE[0]).long;
export const awayLabel = (c) => (c.away ? 'We left' : 'We were home');
/** The crate stay going on right now. One left open for over a day is treated as forgotten. */
export const inCrate = () =>
  list('crate').find((c) => c.timed && !c.out && Date.now() - new Date(c.at).getTime() < 24 * 3600000) || null;
export function logCrate({ ease, whine, nap, away }) {
  const rec = put('crate', { at: now(), ease, whine, timed: true, away: !!away });
  const down = nap && !asleep() ? put('sleep', { start: rec.at, where: 'crate' }) : null;
  const label = away ? 'In the crate · you left' : 'In the crate';
  logged(rec, label, [`put ${pupName()} in the crate`, `${easeOf(rec).name} · ${away ? 'nobody home' : whineLabel(whine).toLowerCase()}`], null, down ? [[down.id, 'start']] : undefined);
  return rec;
}
/** He's out. Also wakes him if he was napping in the crate. */
export function endCrate(c) {
  const rec = put('crate', { ...c, out: now() });
  const nap = asleep();
  const woke = nap && nap.where === 'crate' ? put('sleep', { ...nap, end: rec.out }) : null;
  const min = crateMinutes(rec);
  toast((r) => `Out of the crate · ${dur(crateMinutes(r))}`, {
    undo: () => {
      put('crate', { ...rec, out: undefined });
      if (woke) put('sleep', { ...woke, end: undefined });
    },
    action: { label: 'Took out', run: () => logPotty({ pee: true }) },
    when: { id: rec.id, key: 'out', also: woke ? [[woke.id, 'end']] : undefined },
  });
  pingPartner(`${pupName()} is out of the crate`, `${dur(min)}${rec.away ? ' · home alone' : ''} · ${myName()}`, 'crate');
  return rec;
}
/** Switch "we left" on a stay in progress (left after putting him in, or got home). */
export const setCrateAway = (c, away) => patch(c.id, { away });

export const logTreat = (note = '') => logged(put('treat', { at: now(), note }), 'Treat logged', null);
export const logWater = () => logged(put('water', { at: now() }), 'Water refilled', null);

export const activeWalk = () => list('walk').find((w) => !w.end) || null;
export function startWalk() {
  const rec = put('walk', { start: now() });
  toast('Walk started', { undo: () => remove(rec.id), when: { id: rec.id, key: 'start' } });
  pingPartner(`${myName()} took ${pupName()} for a walk`, `Started ${clock(rec.start, false)}`, 'walk');
  return rec;
}
export function endWalk(w) {
  const rec = put('walk', { ...w, end: now() });
  const min = Math.round((new Date(rec.end) - new Date(rec.start)) / 60000);
  toast((r) => `Walk saved · ${Math.round((new Date(r.end) - new Date(r.start)) / 60000)} min`, { undo: () => put('walk', { ...rec, end: undefined }), when: { id: rec.id, key: 'end' } });
  pingPartner(`${pupName()} is back from a walk`, `${min} min with ${myName()}`, 'walk');
  return rec;
}

/* ---------- Sleep ---------- */
//   sleep { start, end?, where: 'crate'|'bed'|'other' }   end missing = asleep right now

export const asleep = () => list('sleep').find((x) => !x.end) || null;
export function startSleep(where = 'crate') {
  const rec = put('sleep', { start: now(), where });
  toast(`${pupName()} is asleep`, { undo: () => remove(rec.id), when: { id: rec.id, key: 'start' } });
  pingPartner(`${pupName()} is asleep`, `${where === 'crate' ? 'In the crate' : 'Napping'} · ${clock(rec.start, false)}`, 'sleep');
  return rec;
}
export function endSleep(x) {
  const rec = put('sleep', { ...x, end: now() });
  const min = Math.round((new Date(rec.end) - new Date(rec.start)) / 60000);
  // Puppies usually need to go right after waking: offer it in one tap.
  toast((r) => `Slept ${dur((new Date(r.end) - new Date(r.start)) / 60000)}`, { undo: () => put('sleep', { ...rec, end: undefined }), action: { label: 'Took out', run: () => logPotty({ pee: true }) }, when: { id: rec.id, key: 'end' } });
  pingPartner(`${pupName()} woke up`, `Slept ${dur(min)}`, 'sleep');
  return rec;
}
/** Minutes asleep (counting only the part inside [from, to)). */
export function sleepMinutes(x, from, to) {
  const a = Math.max(new Date(x.start).getTime(), from);
  const b = Math.min(x.end ? new Date(x.end).getTime() : Date.now(), to);
  return Math.max(0, (b - a) / 60000);
}

export function logCare(item, note = '') {
  const rec = put('carelog', { itemId: item.id, at: now(), note });
  return logged(rec, `${item.name} done`, [`did ${item.name.toLowerCase()}`, `for ${pupName()}`]);
}
export function logWeight(lbs, date = dayKey(), note = '') {
  const rec = put('weight', { date, lbs: +lbs, note });
  return logged(rec, `${lbs} lb saved`, [`weighed ${pupName()}`, `${lbs} lb`]);
}
export function logBehavior(data, action) {
  const rec = put('behavior', { at: now(), level: 2, ...data });
  return logged(rec, data.note ? 'Noted' : `${behaviorName(data.type)} logged`, [`logged ${behaviorName(data.type).toLowerCase()}`, data.note || pupName()], action);
}

/** Pee or poop inside. Counts as a potty trip (for the timing guess) and as an accident. */
export function logAccident({ pee, poop }) {
  const what = pee && poop ? 'Pee + poop' : pee ? 'Pee' : 'Poop';
  const rec = put('potty', { at: now(), pee: !!pee, poop: !!poop, inside: true });
  return logged(rec, `Accident · ${what.toLowerCase()} inside`, [`logged an accident`, `${what} inside · ${clock(rec.at, false)}`]);
}

/** Delete with an Undo toast. */
export function removeWithUndo(id, label = 'Deleted') {
  remove(id);
  toast(label, { undo: () => restore(id) });
}

/* ---------- Day view ---------- */

const atOf = (r) => r.at || r.start || (r.date ? `${r.date}T12:00:00` : r.created);
export const onDay = (r, date) => dayKey(atOf(r)) === date;

export const EVENT_KINDS = ['potty', 'meal', 'treat', 'water', 'walk', 'carelog', 'weight', 'behavior', 'photo', 'first', 'session', 'sleep', 'crate'];
export function eventsOn(date) {
  const out = [];
  for (const k of EVENT_KINDS) for (const r of list(k)) if (onDay(r, date)) out.push({ kind: k, r, at: atOf(r) });
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

export const mealPlan = () =>
  list('mealplan')
    .filter((m) => m.active !== false)
    .sort((a, b) => toMin(a.time) - toMin(b.time) || (a.order || 0) - (b.order || 0));
export const mealsOn = (date) => list('meal').filter((m) => onDay(m, date));

export function lastOf(kind, test = () => true) {
  let best = null;
  for (const r of list(kind)) if (test(r) && (!best || atOf(r) > atOf(best))) best = r;
  return best;
}

/* ---------- Care ---------- */

export const CARE_TYPES = [
  { id: 'flea', name: 'Flea & tick', every: 30 },
  { id: 'heartworm', name: 'Heartworm', every: 30 },
  { id: 'nails', name: 'Nail trim', every: 14 },
  { id: 'bath', name: 'Bath', every: 21 },
  { id: 'brush', name: 'Brushing', every: 1 },
  { id: 'groomer', name: 'Groomer', every: 56 },
  { id: 'custom', name: 'Other', every: 30 },
];
export const careItems = () => list('careitem').sort((a, b) => (a.order || 0) - (b.order || 0));
export const careLogs = (itemId) => list('carelog').filter((l) => l.itemId === itemId).sort((a, b) => b.at.localeCompare(a.at));

/** { last, due (day key), daysLeft, state: 'never'|'ok'|'soon'|'due'|'late' } */
export function careStatus(item, today = dayKey()) {
  const last = careLogs(item.id)[0];
  let due = null;
  if (item.nextDate) due = item.nextDate;
  if (last) {
    const fromLast = addDays(dayKey(last.at), item.everyDays || 30);
    if (!due || dayKey(last.at) >= due) due = fromLast;
  }
  if (!due) return { last: null, due: null, daysLeft: null, state: 'never' };
  const daysLeft = daysBetween(today, due);
  const state = daysLeft < 0 ? 'late' : daysLeft === 0 ? 'due' : daysLeft <= Math.max(1, Math.round((item.everyDays || 30) / 7)) ? 'soon' : 'ok';
  return { last, due, daysLeft, state };
}

/** Days in a row (through today, or through yesterday if not done yet today). */
export function streak(itemId, today = dayKey()) {
  const days = new Set(careLogs(itemId).map((l) => dayKey(l.at)));
  let d = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export const DEFAULT_CARE = [
  { type: 'flea', name: 'Flea & tick', everyDays: 30 },
  { type: 'heartworm', name: 'Heartworm', everyDays: 30 },
  { type: 'nails', name: 'Nail trim', everyDays: 14 },
  { type: 'bath', name: 'Bath', everyDays: 21 },
  { type: 'brush', name: 'Brushing', everyDays: 1 },
  { type: 'groomer', name: 'Groomer', everyDays: 56 },
];
export const DEFAULT_MEALS = [
  { label: 'Breakfast', time: '07:00', amount: '' },
  { label: 'Lunch', time: '12:00', amount: '' },
  { label: 'Dinner', time: '17:00', amount: '' },
];
/** First-time setup for a new pup. */
export function seedNewPup() {
  DEFAULT_CARE.forEach((c, i) => put('careitem', { ...c, order: i }));
  DEFAULT_MEALS.forEach((m, i) => put('mealplan', { ...m, order: i, active: true }));
  seedTraining();
}

/* ---------- Behavior ---------- */

export const BEHAVIORS = [
  { id: 'biting', name: 'Biting / nipping' },
  { id: 'chewing', name: 'Chewing' },
  { id: 'barking', name: 'Barking' },
  { id: 'whining', name: 'Whining' },
  { id: 'jumping', name: 'Jumping up' },
  { id: 'pulling', name: 'Leash pulling' },
  { id: 'zoomies', name: 'Zoomies' },
  { id: 'good', name: 'Good moment' },
  { id: 'other', name: 'Other' },
];
export const behaviorName = (id) => (BEHAVIORS.find((b) => b.id === id) || BEHAVIORS[BEHAVIORS.length - 1]).name;

/* ---------- Potty patterns ---------- */

/** Typical time between potty trips (daytime only), from the last 14 days. Minutes, or null. */
export function typicalGap(days = 14) {
  const since = Date.now() - days * 86400000;
  const times = list('potty')
    .map((p) => new Date(p.at).getTime())
    .filter((t) => t >= since)
    .sort((a, b) => a - b);
  const gaps = [];
  for (let i = 1; i < times.length; i++) {
    const g = (times[i] - times[i - 1]) / 60000;
    if (g >= 15 && g <= 6 * 60) gaps.push(g); // skip doubles and overnight
  }
  if (gaps.length < 4) return null;
  gaps.sort((a, b) => a - b);
  return gaps[Math.floor(gaps.length / 2)];
}
