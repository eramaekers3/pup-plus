// One toast at a time, with an optional Undo and extra action.
//
// `when` adds quick −5 / −10 / −15 minute buttons for something just logged (see ui.jsx):
//   { id, key: 'at' | 'start' | 'end', also?: [[id, key]] }
// With it, `text` can be a function of the record, so the words keep up as the time changes.
import { useSyncExternalStore } from 'react';

let current = null;
let timer = null;
const ls = new Set();
const emit = () => ls.forEach((l) => l());

let stay = 4200;
export function toast(text, { undo, action, when, ms = when ? 9000 : 4200, id } = {}) {
  clearTimeout(timer);
  current = { text, undo, action, when, key: Date.now(), id };
  stay = ms;
  emit();
  timer = setTimeout(dismissToast, ms);
}
export function dismissToast() {
  clearTimeout(timer);
  current = null;
  emit();
}
/** Start the countdown over, while you're still using the toast. */
export function holdToast() {
  clearTimeout(timer);
  if (current) timer = setTimeout(dismissToast, stay);
}
/** Change the toast that's showing (e.g. drop its action once used) and start the countdown over. */
export function updateToast(changes) {
  if (!current) return;
  current = { ...current, ...changes };
  emit();
  holdToast();
}
export const useToast = () =>
  useSyncExternalStore(
    (l) => {
      ls.add(l);
      return () => ls.delete(l);
    },
    () => current
  );
