// Reactions on anything in the Today timeline (a potty trip, a walk, a nap…). Each reaction is its
// own record (one per person per emoji per item), so both of you can react at the same moment
// without overwriting each other.
//   reaction { targetId, emoji }   id = stable from item + person + emoji

import { put, list, get, remove, stableId, myId } from './store.js';
import { myName, pupName } from './session.js';
import { pingPartner } from './lib/push.js';

export const GOOD = ['❤️', '😍', '🥹', '😂', '🐶', '🔥'];
export const BAD = ['😬', '😤', '😩', '🙄', '💩', '👎'];
export const EMOJI = [...GOOD, ...BAD];

const idFor = (targetId, emoji, who = myId()) => stableId(`react:${targetId}:${who}:${emoji}`);

/** [{ emoji, count, mine, who: [userIds] }] in the order above. */
export function reactionsFor(targetId) {
  const rs = list('reaction').filter((r) => r.targetId === targetId);
  return EMOJI.map((emoji) => {
    const who = rs.filter((r) => r.emoji === emoji).map((r) => r.by);
    return { emoji, count: who.length, mine: who.includes(myId()), who };
  }).filter((r) => r.count > 0);
}

/** label: what it was, for the other phone's ping ("Pee + poop", "Walk · 25 min"). */
export function toggleReaction(target, emoji, label = '') {
  const id = idFor(target.id, emoji);
  const cur = get(id);
  if (cur) {
    remove(id);
    return false;
  }
  put('reaction', { id, targetId: target.id, emoji, by: myId() });
  if (target.by && target.by !== myId()) pingPartner(`${myName()} reacted ${emoji}`, label ? `to ${pupName()}’s ${label.toLowerCase()}` : `to your log`, 'reaction');
  return true;
}

/** Double-tap: adds a heart (never removes one). */
export function heart(target, label) {
  if (!get(idFor(target.id, '❤️'))) toggleReaction(target, '❤️', label);
}
