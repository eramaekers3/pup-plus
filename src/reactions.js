// Reactions on anything in the Today timeline (a potty trip, a walk, a nap…). Each reaction is its
// own record (one per person per emoji per item), so both of you can react at the same moment
// without overwriting each other.
//   reaction { targetId, emoji }   id = stable from item + person + emoji
//
// Any emoji works. Each person's quick row is their own 5 most-used, filled out with defaults
// until they've reacted enough.

import { put, list, get, remove, stableId, myId } from './store.js';
import { myName, pupName } from './session.js';
import { pingPartner } from './lib/push.js';

export const DEFAULT_QUICK = ['❤️', '😂', '🥹', '😬', '💩'];
// Suggestions in the "more" panel.
export const GOOD = ['❤️', '😍', '🥹', '😂', '🐶', '🔥', '👏', '🥳', '⭐', '💯', '😇', '🦴'];
export const BAD = ['😬', '😤', '😩', '🙄', '💩', '👎', '😡', '🤦', '😭', '😵‍💫', '🫠', '🚫'];
const NEG = new Set(BAD);
export const isNegative = (e) => NEG.has(e);

const idFor = (targetId, emoji, who = myId()) => stableId(`react:${targetId}:${who}:${emoji}`);

/** [{ emoji, count, mine, who: [userIds] }], in the order they were first used on this item. */
export function reactionsFor(targetId) {
  const rs = list('reaction')
    .filter((r) => r.targetId === targetId)
    .sort((a, b) => (a.created || '').localeCompare(b.created || ''));
  const out = [];
  for (const r of rs) {
    let g = out.find((x) => x.emoji === r.emoji);
    if (!g) out.push((g = { emoji: r.emoji, count: 0, mine: false, who: [] }));
    g.count++;
    g.who.push(r.by);
    if (r.by === myId()) g.mine = true;
  }
  return out;
}

/** This person's 5 most-used emoji (ties go to the most recent), topped up with defaults. */
export function myQuick() {
  const tally = new Map();
  for (const r of list('reaction')) {
    if (r.by !== myId()) continue;
    const t = tally.get(r.emoji) || { n: 0, last: '' };
    t.n++;
    if ((r.created || '') > t.last) t.last = r.created || '';
    tally.set(r.emoji, t);
  }
  const top = [...tally.entries()].sort((a, b) => b[1].n - a[1].n || b[1].last.localeCompare(a[1].last)).map(([e]) => e);
  for (const d of DEFAULT_QUICK) if (top.length < 5 && !top.includes(d)) top.push(d);
  return top.slice(0, 5);
}

/** The first emoji in whatever was typed, or null. */
export function firstEmoji(text) {
  const s = String(text || '').trim();
  if (!s) return null;
  const first = typeof Intl !== 'undefined' && Intl.Segmenter ? [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)][0].segment : [...s][0];
  return /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(first) ? first : null;
}

/** label: what it was, for the other phone's ping ("Pee + poop", "Walk · 25 min"). */
export function toggleReaction(target, emoji, label = '') {
  const id = idFor(target.id, emoji);
  const cur = get(id);
  if (cur) {
    remove(id);
    return false;
  }
  put('reaction', { id, targetId: target.id, emoji, by: myId(), created: new Date().toISOString() });
  if (target.by && target.by !== myId()) pingPartner(`${myName()} reacted ${emoji}`, label ? `to ${pupName()}’s ${label.toLowerCase()}` : `to your log`, 'reaction');
  return true;
}

/** Double-tap: adds your top reaction (never removes one). */
export function heart(target, label) {
  const e = myQuick()[0];
  if (!get(idFor(target.id, e))) toggleReaction(target, e, label);
  return e;
}
