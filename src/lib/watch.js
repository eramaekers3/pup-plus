// Gives your Apple Watch its own key, from the iPhone app. The key goes to the watch; only its
// fingerprint is saved (pup_watch_keys, see supabase/watch.sql). Does nothing in Safari.
import { useEffect } from 'react';
import { supabase } from '../supabase.js';
import { ask, isNative, tell } from './native.js';

const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function giveKey(userId, householdId) {
  if (!(await ask('watch.needsKey'))) return;
  const key = `ppw_${hex(crypto.getRandomValues(new Uint8Array(32)))}`;
  const key_hash = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)));
  const { error } = await supabase.from('pup_watch_keys').insert({ key_hash, user_id: userId, household_id: householdId });
  if (error) throw error;
  await ask('watch.key', { key });
}

/** Mount once: connects the watch when you're signed in, checking again each time you come back. */
export function useWatchKey(userId, householdId) {
  useEffect(() => {
    if (!isNative || !supabase || !userId || !householdId) return;
    let busy = false;
    const go = () => {
      if (busy || document.visibilityState !== 'visible') return;
      busy = true;
      giveKey(userId, householdId).catch(() => {}).finally(() => (busy = false));
    };
    go();
    document.addEventListener('visibilitychange', go);
    return () => document.removeEventListener('visibilitychange', go);
  }, [userId, householdId]);
}

/** Signing out: the watch forgets its key, and the key stops working. */
export async function forgetWatch() {
  if (!isNative || !supabase) return;
  tell('watch.clear');
  const { data } = await supabase.auth.getSession();
  if (data.session) await supabase.from('pup_watch_keys').delete().eq('user_id', data.session.user.id);
}
