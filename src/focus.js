// Priority focuses: the top 1–3 things to work on with the pup right now.
//
//   focus { title, commandId?, why?, rank (1–3), practice: [iso], doneAt? }
//
// A focus is either one of your commands (progress comes from its mastery) or your own goal, like
// "Calm in the crate", which you mark as practiced each day you work on it.

import { put, list, get, patch } from './store.js';
import { myName, pupName } from './session.js';
import { pingPartner } from './lib/push.js';
import { dayKey } from './lib/dates.js';
import { toast } from './components/toast.js';
import { removeWithUndo } from './model.js';

export const MAX_FOCUS = 3;

/** Common puppy priorities you can add in one tap. `command` ones link to that command word. */
export const SUGGESTED = [
  { title: 'Potty outside', why: 'Out after sleep, play and meals. Reward right as he finishes.' },
  { title: 'Calm in the crate', why: 'Short, easy crate time with a chew. Open the door only when he is quiet.' },
  { title: 'Name recognition', why: 'Say his name once, reward the look. Never pair it with anything bad.' },
  { title: 'Come', command: 'Come', why: 'The most important one. Always make coming to you the best thing.' },
  { title: 'Loose-leash walking', why: 'Stop when the leash goes tight, go when it is loose.' },
  { title: 'Gentle mouth', why: 'Yelp or pause play when teeth hit skin, then give a toy to chew instead.' },
  { title: 'Settle on a mat', why: 'Reward calm, lying down on his spot. Build the time slowly.' },
  { title: 'Leave it', command: 'Leave it', why: 'Keeps him safe from things he should not pick up.' },
  { title: 'Engagement', why: 'Get him excited about you: find the treat or toy he loves most and keep sessions short.' },
  { title: 'Alone time', why: 'A few minutes apart at a time, so being alone stays no big deal.' },
  { title: 'Handling', why: 'Touch paws, ears and mouth, then treat. Makes nails, baths and the vet easier.' },
];

export const focuses = () => list('focus');
export const activeFocus = () => focuses().filter((f) => !f.doneAt && (!f.commandId || get(f.commandId))).sort((a, b) => (a.rank || 9) - (b.rank || 9));
export const doneFocus = () => focuses().filter((f) => f.doneAt).sort((a, b) => b.doneAt.localeCompare(a.doneAt));
export const focusFor = (commandId) => activeFocus().find((f) => f.commandId === commandId) || null;
export const isFull = () => activeFocus().length >= MAX_FOCUS;

export const focusTitle = (f) => (f.commandId && get(f.commandId) ? get(f.commandId).word : f.title || 'Focus');

/** Keeps ranks 1, 2, 3 with no gaps. */
function compact() {
  activeFocus().forEach((f, i) => {
    if (f.rank !== i + 1) patch(f.id, { rank: i + 1 });
  });
}

export function addFocus({ title, commandId, why }) {
  if (isFull()) {
    toast(`You can have ${MAX_FOCUS} focuses at a time`);
    return null;
  }
  if (commandId && focusFor(commandId)) return focusFor(commandId);
  const rec = put('focus', { title: title || '', commandId: commandId || undefined, why: why || undefined, rank: activeFocus().length + 1, practice: [] });
  compact();
  toast(`Focus #${rec.rank}: ${focusTitle(rec)}`);
  pingPartner(`New training focus for ${pupName()}`, `${myName()} made ${focusTitle(rec)} priority #${rec.rank}`, 'training');
  return rec;
}

export function updateFocus(f, changes) {
  return put('focus', { ...f, ...changes });
}

/** Moves a focus to a new priority; the one there swaps into its old spot. */
export function setRank(f, rank) {
  const other = activeFocus().find((x) => x.rank === rank && x.id !== f.id);
  if (other) patch(other.id, { rank: f.rank });
  patch(f.id, { rank });
  compact();
}

export function completeFocus(f) {
  patch(f.id, { doneAt: new Date().toISOString(), rank: undefined });
  compact();
  toast(`${focusTitle(f)} done 🎉`);
  pingPartner(`${pupName()} finished a focus`, `${focusTitle(f)} is done`, 'training');
}

export function reopenFocus(f) {
  if (isFull()) {
    toast(`Finish or remove a focus first (max ${MAX_FOCUS})`);
    return;
  }
  patch(f.id, { doneAt: undefined, rank: activeFocus().length + 1 });
  compact();
}

export function removeFocus(f) {
  removeWithUndo(f.id, `${focusTitle(f)} removed from focus`);
  compact();
}

/* ---------- Practice (for your own goals) ---------- */

const days = (f) => [...new Set((f.practice || []).map(dayKey))];
export const practicedToday = (f) => days(f).includes(dayKey(new Date().toISOString()));

export function togglePracticedToday(f) {
  const today = dayKey(new Date().toISOString());
  const rest = (f.practice || []).filter((p) => dayKey(p) !== today);
  if (rest.length === (f.practice || []).length) {
    updateFocus(f, { practice: [...rest, new Date().toISOString()].slice(-120) });
    toast(`Practiced ${focusTitle(f)} today`);
  } else updateFocus(f, { practice: rest });
}

/** { week: days practiced in the last 7, streak: days in a row ending today or yesterday, total } */
export function practiceStats(f) {
  const set = new Set(days(f));
  const now = new Date();
  const key = (n) => dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n, 12).toISOString());
  let week = 0;
  for (let i = 0; i < 7; i++) if (set.has(key(i))) week++;
  let streak = 0;
  let i = set.has(key(0)) ? 0 : 1;
  while (set.has(key(i))) {
    streak++;
    i++;
  }
  return { week, streak, total: set.size };
}
