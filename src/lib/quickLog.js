// The iPhone app's extras: buttons outside the app (Siri, Control Center, Lock Screen) that log
// something here, and the walk timer on the Lock Screen. Does nothing in Safari.
import { useEffect } from 'react';
import { isNative, tell } from './native.js';
import { activeWalk, endWalk, lastOf, logMeal, logPotty, startWalk } from '../model.js';
import { useKind } from '../store.js';
import { pupName } from '../session.js';

function run({ type, what, at }) {
  // A tap from minutes ago that only got here now (no signal, say) isn't worth guessing about.
  if (type !== 'log' || Date.now() - at > 3 * 60000) return;
  const when = new Date(at).toISOString();
  if (what === 'pee') logPotty({ pee: true, at: when });
  else if (what === 'poop') logPotty({ poop: true, at: when });
  else if (what === 'meal') logMeal({ at: when });
  else if (what === 'walk') {
    const w = activeWalk();
    if (w) endWalk(w);
    else startWalk();
  }
}

export function useQuickLog() {
  useEffect(() => {
    if (!isNative) return;
    const drain = () => (window.__plusActions || []).splice(0).forEach(run);
    drain();
    window.addEventListener('plus:action', drain);
    return () => window.removeEventListener('plus:action', drain);
  }, []);
}

export function useWalkOnLockScreen() {
  useKind('walk');
  useKind('potty');
  const w = activeWalk();
  const start = w && w.start;
  // The last pee and poop on this walk.
  const on = (what) => {
    const last = start && lastOf('potty', (p) => p[what] && p.at >= start);
    return last ? Date.parse(last.at) : null;
  };
  const pee = on('pee');
  const poop = on('poop');
  useEffect(() => {
    if (!isNative) return;
    if (!start) return void tell('walk.end');
    tell('walk.set', { name: pupName(), startedAt: Date.parse(start), pee, poop });
  }, [start, pee, poop]);
}
