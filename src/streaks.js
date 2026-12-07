// Streaks and badges.
import { list, get, put, stableId, hasPulled } from './store.js';
import { getSession } from './session.js';
import { dayKey, daysBetween, addDays } from './lib/dates.js';
import { commands, mastery } from './training.js';
import { items, itemStatus } from './social.js';
import { toast } from './components/toast.js';

/** Days in a row with no accident inside. { current, best, since } */
export function accidentStreak(today = dayKey()) {
  const potty = list('potty');
  if (!potty.length) return { current: 0, best: 0 };
  const first = potty.reduce((a, p) => (dayKey(p.at) < a ? dayKey(p.at) : a), today);
  const bad = [...new Set(potty.filter((p) => p.inside).map((p) => dayKey(p.at)))].sort();
  if (!bad.length) {
    const n = daysBetween(first, today) + 1;
    return { current: n, best: n, since: first };
  }
  const last = bad[bad.length - 1];
  const current = last === today ? 0 : daysBetween(last, today);
  let best = Math.max(current, daysBetween(first, bad[0]));
  for (let i = 1; i < bad.length; i++) best = Math.max(best, daysBetween(bad[i - 1], bad[i]) - 1);
  return { current, best, since: addDays(last, 1) };
}

/** Crate entries in a row where he went right in. { current, best } */
export function crateStreak() {
  const cs = list('crate').sort((a, b) => a.at.localeCompare(b.at));
  let run = 0;
  let best = 0;
  for (const c of cs) {
    run = c.ease === 'easy' ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return { current: run, best };
}

const count = (kind, f = () => true) => list(kind).filter(f).length;
const hours = (x) => (x.end ? (new Date(x.end) - new Date(x.start)) / 3600000 : 0);

// [key, emoji, name, how-to, test(ctx) → [have, need]]
export const BADGES = [
  ['acc3', '🌱', '3 days accident-free', 'No potty inside for 3 days', (c) => [c.acc.best, 3]],
  ['acc7', '🔥', 'Accident-free week', '7 days in a row', (c) => [c.acc.best, 7]],
  ['acc14', '💪', 'Two clean weeks', '14 days in a row', (c) => [c.acc.best, 14]],
  ['acc30', '🏆', 'House-trained month', '30 days in a row', (c) => [c.acc.best, 30]],
  ['signal1', '🔔', 'Asked to go out', 'First time he signals', (c) => [c.signals, 1]],
  ['signal25', '🛎️', 'Door bell pro', 'Signal 25 times', (c) => [c.signals, 25]],
  ['crate5', '📦', 'Crate curious', '5 easy crates in a row', (c) => [c.crate.best, 5]],
  ['crate15', '🏠', 'Crate is home', '15 easy crates in a row', (c) => [c.crate.best, 15]],
  ['night', '🌙', 'Slept through', 'A 7-hour night', (c) => [c.longNight, 1]],
  ['level1', '🎯', 'First level up', 'Pass a training level', (c) => [c.levels, 1]],
  ['master1', '🥇', 'First trick mastered', 'Master a command', (c) => [c.mastered, 1]],
  ['master5', '🎓', 'Good boy degree', 'Master 5 commands', (c) => [c.mastered, 5]],
  ['social10', '👋', 'Social butterfly', '10 socialization items done', (c) => [c.social, 10]],
  ['social30', '🌎', 'Seen it all', '30 socialization items done', (c) => [c.social, 30]],
  ['walks10', '🦮', 'Ten walks', 'Log 10 walks', (c) => [c.walks, 10]],
  ['walks50', '🥾', 'Trail regular', 'Log 50 walks', (c) => [c.walks, 50]],
  ['double', '📈', 'Doubled up', 'Double his first weigh-in', (c) => [c.growth, 2]],
  ['weekly4', '📸', 'Month of weeklies', '4 weekly growth photos', (c) => [c.weekly, 4]],
  ['firsts5', '⭐', 'Five firsts', 'Log 5 firsts', (c) => [c.firsts, 5]],
];

function context() {
  const ws = list('weight').sort((a, b) => a.date.localeCompare(b.date));
  const cmds = commands().map((c) => mastery(c.id));
  return {
    acc: accidentStreak(),
    crate: crateStreak(),
    signals: count('potty', (p) => p.signaled),
    longNight: count('sleep', (x) => {
      const h = new Date(x.start).getHours();
      return hours(x) >= 7 && (h >= 19 || h < 3);
    }),
    levels: cmds.reduce((a, m) => a + Math.min(m.level, 4), 0),
    mastered: cmds.filter((m) => m.level >= 4).length,
    social: items().filter((i) => itemStatus(i.key).done).length,
    walks: count('walk', (w) => w.end),
    growth: ws.length >= 2 ? Math.floor((ws[ws.length - 1].lbs / ws[0].lbs) * 10) / 10 : 0,
    weekly: count('photo', (p) => p.weekly),
    firsts: count('first'),
  };
}

const badgeId = (key) => stableId(`${getSession().household.id}:badge:${key}`);

/** [{ key, emoji, name, how, have, need, earned: date|null }] */
export function badges() {
  const ctx = context();
  return BADGES.map(([key, emoji, name, how, test]) => {
    const [have, need] = test(ctx);
    const rec = get(badgeId(key));
    return { key, emoji, name, how, have: Math.min(have, need), need, earned: rec ? rec.at : null };
  });
}

/** Saves any newly earned badges (same id on both phones) and celebrates them. */
let checking = false;
export function checkBadges() {
  if (checking || !hasPulled() || !getSession().household) return;
  checking = true;
  try {
    const fresh = badges().filter((b) => !b.earned && b.have >= b.need);
    for (const b of fresh) put('badge', { id: badgeId(b.key), key: b.key, at: new Date().toISOString() });
    if (fresh.length) toast(`${fresh[0].emoji} New badge: ${fresh[0].name}${fresh.length > 1 ? ` +${fresh.length - 1}` : ''}`, { ms: 5000 });
  } finally {
    checking = false;
  }
}
