// One toast at a time, with an optional Undo and extra action.
//
// `when` adds quick −5 / −10 / −15 minute buttons for something just logged (see ui.jsx):
//   { id, key: 'at' | 'start' | 'end', also?: [[id, key]] }
// With it, `text` can be a function of the record, so the words keep up as the time changes.
import { useSyncExternalStore } from 'react';

let current = null;
let timer = null;
let ends = 0; // when the countdown runs out
let left = 0; // what's left of it while a finger is on the toast
const OUT = 240; // matches toastOut in styles.css
const ls = new Set();
const emit = () => ls.forEach((l) => l());

function countdown(ms) {
  clearTimeout(timer);
  ends = Date.now() + ms;
  timer = setTimeout(dismissToast, ms);
}

let count = 0;
export function toast(text, { undo, action, when, ms = when ? 5000 : 4200, id } = {}) {
  current = { text, undo, action, when, ms, key: ++count, turn: 0, id };
  emit();
  countdown(ms);
}
/** Animates out, then goes. */
export function dismissToast() {
  clearTimeout(timer);
  if (!current || current.leaving) return;
  current = { ...current, leaving: true };
  emit();
  timer = setTimeout(() => {
    current = null;
    emit();
  }, OUT);
}
/** Change the toast that's showing (e.g. drop its action once used) and start the countdown over. */
export function updateToast(changes) {
  if (!current || current.leaving) return;
  current = { ...current, ...changes, turn: current.turn + 1 };
  emit();
  countdown(current.ms);
}
/** Start the countdown over, while you're still using the toast. */
export const holdToast = () => updateToast({});
/** Stop the clock while a finger is on it, and carry on after. */
export function pauseToast() {
  if (!current || current.leaving) return;
  clearTimeout(timer);
  left = Math.max(400, ends - Date.now());
}
export function resumeToast() {
  if (current && !current.leaving) countdown(left);
}
export const useToast = () =>
  useSyncExternalStore(
    (l) => {
      ls.add(l);
      return () => ls.delete(l);
    },
    () => current
  );
