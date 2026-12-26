// Gives your Apple Watch, and the walk buttons on the Lock Screen, keys of their own, from the iPhone
// app. A key goes to the device; only its fingerprint is saved (pup_watch_keys, see supabase/watch.sql). Does nothing in Safari.
import { useEffect } from 'react';
import { supabase } from '../supabase.js';
import { ask, isNative, tell } from './native.js';

const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');

/** `who` is watch or phone. */
async function giveKey(who, userId, householdId) {
  if (!(await ask(`${who}.needsKey`))) return;
  const key = `ppw_${hex(crypto.getRandomValues(new Uint8Array(32)))}`;
  const key_hash = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)));
  const { error } = await supabase.from('pup_watch_keys').insert({ key_hash, user_id: userId, household_id: householdId });
  if (error) throw error;
  await ask(`${who}.key`, { key });
}

/** Mount once: connects them when you're signed in, checking again each time you come back. */
export function useWatchKey(userId, householdId) {
  useEffect(() => {
    if (!isNative || !supabase || !userId || !householdId) return;
    let busy = false;
    const go = () => {
      if (busy || document.visibilityState !== 'visible') return;
      busy = true;
      const give = (who) => giveKey(who, userId, householdId).catch(() => {});
      give('phone')
        .then(() => give('watch'))
        .finally(() => (busy = false));
    };
    go();
    document.addEventListener('visibilitychange', go);
    return () => document.removeEventListener('visibilitychange', go);
  }, [userId, householdId]);
}

/** Signing out: both forget their keys, and the keys stop working. */
export async function forgetWatch() {
  if (!isNative || !supabase) return;
  tell('phone.clear');
  tell('watch.clear');
  const { data } = await supabase.auth.getSession();
  if (data.session) await supabase.from('pup_watch_keys').delete().eq('user_id', data.session.user.id);
}
