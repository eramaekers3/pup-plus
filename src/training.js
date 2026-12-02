// Training: your words and actions for each command, sessions logged as "8 of 10", and mastery
// measured in four settings that get harder.
//
//   command  { word, action, notes?, order }
//   session  { at, setting, minutes?, note?, results: [{ commandId, hit, tries }] }
//
// A level is passed when, over the last 30 reps in that setting, he has at least 20 reps across
// at least 3 different days and gets it right 80% of the time or better.

import { put, list, get, everExisted, stableId } from './store.js';
import { getSession, myName, pupName } from './session.js';
import { pingPartner } from './lib/push.js';
import { dayKey } from './lib/dates.js';
import { toast } from './components/toast.js';

export const SETTINGS = [
  { id: 0, name: 'Home', hint: 'Quiet room, no distractions' },
  { id: 1, name: 'Distractions', hint: 'Inside with toys, food, people around' },
  { id: 2, name: 'Outside', hint: 'On leash, outdoors' },
  { id: 3, name: 'Anywhere', hint: 'Busy places, off leash or at a distance' },
];
export const NEED = { reps: 20, days: 3, rate: 0.8, window: 30 };

export const STARTER = [
  { word: 'Sit', action: '' },
  { word: 'Down', action: '' },
  { word: 'Stay', action: '' },
  { word: 'Come', action: '' },
  { word: 'Heel', action: 'Point to your leg' },
  { word: 'Leave it', action: '' },
  { word: 'Place', action: '' },
  { word: 'Touch', action: '' },
  { word: 'Drop it', action: '' },
  { word: 'Off', action: '' },
];

const hid = () => getSession().household && getSession().household.id;
const markerId = () => stableId(`${hid()}:training-seeded`);

/** Adds the starter commands once per pup. Ids are the same on both phones, so no duplicates. */
export function seedTraining() {
  if (!hid() || everExisted(markerId())) return;
  STARTER.forEach((c, i) => {
    const id = stableId(`${hid()}:command:${c.word}`);
    if (!everExisted(id)) put('command', { ...c, id, order: i });
  });
  put('marker', { id: markerId(), what: 'training-seeded' });
}

export const commands = () => list('command').sort((a, b) => (a.order || 0) - (b.order || 0));
export const sessions = () => list('session').sort((a, b) => b.at.localeCompare(a.at));

/** Every rep group for a command, newest first: [{ setting, hit, tries, at, day }] */
export function repsFor(commandId) {
  const out = [];
  for (const s of sessions()) for (const r of s.results || []) if (r.commandId === commandId && r.tries > 0) out.push({ setting: s.setting || 0, hit: r.hit, tries: r.tries, at: s.at, day: dayKey(s.at) });
  return out;
}

/** How one setting is going: the last 30 reps there. */
export function levelStats(groups) {
  let reps = 0;
  let hits = 0;
  const days = new Set();
  for (const g of groups) {
    if (reps >= NEED.window) break;
    const take = Math.min(g.tries, NEED.window - reps);
    hits += Math.round((g.hit / g.tries) * take);
    reps += take;
    days.add(g.day);
  }
  const rate = reps ? hits / reps : 0;
  const passed = reps >= NEED.reps && days.size >= NEED.days && rate >= NEED.rate;
  const progress = (Math.min(1, reps / NEED.reps) + Math.min(1, days.size / NEED.days) + Math.min(1, rate / NEED.rate)) / 3;
  return { reps, hits, days: days.size, rate, passed, progress: passed ? 1 : progress };
}

/**
 * { level: current setting (0–3, 4 = mastered), levels: [stats per setting], overall 0–1, allTime }
 * Levels go in order: Distractions only counts once Home is passed, and so on.
 */
export function mastery(commandId) {
  const groups = repsFor(commandId);
  const levels = SETTINGS.map((s) => levelStats(groups.filter((g) => g.setting === s.id)));
  let level = 0;
  while (level < 4 && levels[level].passed) level++;
  const overall = level >= 4 ? 1 : (level + levels[level].progress) / 4;
  const allHits = groups.reduce((a, g) => a + g.hit, 0);
  const allTries = groups.reduce((a, g) => a + g.tries, 0);
  return { level, levels, overall, allTime: { hits: allHits, tries: allTries }, last: groups[0] || null };
}

export function saveSession({ setting, minutes, note, results, at = new Date().toISOString(), existing }) {
  const clean = results.filter((r) => r.tries > 0).map((r) => ({ commandId: r.commandId, hit: Math.min(r.hit, r.tries), tries: r.tries }));
  if (!clean.length) return null;
  const before = existing ? {} : Object.fromEntries(clean.map((r) => [r.commandId, mastery(r.commandId).level]));
  const rec = put('session', { ...(existing || {}), at, setting, minutes: minutes || undefined, note: note || undefined, results: clean });
  if (existing) {
    toast('Session updated');
    return rec;
  }
  // Level-ups get their own message.
  const ups = clean.filter((r) => mastery(r.commandId).level > before[r.commandId]).map((r) => (get(r.commandId) || {}).word);
  const summary = clean.map((r) => `${(get(r.commandId) || {}).word} ${r.hit}/${r.tries}`).join(', ');
  toast(ups.length ? `Level up: ${ups.join(', ')}` : 'Session saved');
  pingPartner(ups.length ? `${pupName()} leveled up ${ups.join(', ')}` : `${myName()} trained ${pupName()}`, summary, 'training');
  return rec;
}
