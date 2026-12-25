// Who's signed in, which pup (household) they belong to, and who else is in it.
import { useEffect, useSyncExternalStore } from 'react';
import { supabase } from './supabase.js';
import { startSync, stopSync, clearLocal } from './store.js';
import { adoptAccountTheme } from './lib/theme.js';
import { forgetWatch } from './lib/watch.js';

const KEY = 'pupplus.session';
let state = (() => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s) return { ...s, ready: false };
  } catch {
    /* ignore */
  }
  return { ready: false, user: null, household: null, members: [] };
})();
const ls = new Set();
function set(changes) {
  state = { ...state, ...changes };
  try {
    const { user, household, members } = state;
    localStorage.setItem(KEY, JSON.stringify({ user: user && { id: user.id, email: user.email }, household, members }));
  } catch {
    /* ignore */
  }
  ls.forEach((l) => l());
}
export const useSession = () =>
  useSyncExternalStore(
    (l) => {
      ls.add(l);
      return () => ls.delete(l);
    },
    () => state
  );
export const getSession = () => state;

/** "Ethan" (from the household), else the email's first part. */
export function nameOf(userId) {
  const m = state.members.find((x) => x.user_id === userId);
  if (m && m.display_name) return m.display_name;
  if (state.user && userId === state.user.id) return 'You';
  return 'Someone';
}
export const myName = () => {
  const m = state.user && state.members.find((x) => x.user_id === state.user.id);
  return (m && m.display_name) || (state.user && state.user.email ? state.user.email.split('@')[0] : 'Someone');
};
export const pupName = () => (state.household && state.household.name) || 'Pup';

export async function loadHousehold() {
  if (!supabase || !state.user) return;
  const { data: mine, error } = await supabase.from('pup_members').select('household_id').eq('user_id', state.user.id).order('joined_at').limit(1);
  if (error) return; // offline: keep the cached copy
  if (!mine.length) {
    stopSync();
    set({ household: null, members: [] });
    return;
  }
  const hid = mine[0].household_id;
  const [{ data: h }, { data: members }] = await Promise.all([
    supabase.from('pup_households').select('*').eq('id', hid).single(),
    supabase.from('pup_members').select('*').eq('household_id', hid).order('joined_at'),
  ]);
  set({ household: h, members: members || [] });
  startSync(hid, { id: state.user.id });
}

export function useAuthListener() {
  useEffect(() => {
    if (!supabase) {
      set({ ready: true });
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      const user = data.session && data.session.user;
      set({ user: user || null, ready: true });
      if (user) {
        adoptAccountTheme(user);
        if (state.household) startSync(state.household.id, { id: user.id });
        loadHousehold();
      }
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      const user = session && session.user;
      if (event === 'SIGNED_IN' && user && (!state.user || state.user.id !== user.id)) {
        set({ user });
        adoptAccountTheme(user);
        loadHousehold();
      } else if (event === 'SIGNED_OUT') {
        stopSync();
        clearLocal();
        set({ user: null, household: null, members: [] });
      }
    });
    return () => sub.subscription.unsubscribe();
  }, []);
}

/* ---------- Account actions ---------- */
const friendly = (e) => (e && e.message ? e.message.replace(/^.*?: /, '') : 'Something went wrong. Try again.');

export async function signIn(email, password) {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message === 'Invalid login credentials' ? 'Wrong email or password.' : friendly(error));
}
export async function signUp(email, password) {
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) throw new Error(friendly(error));
  if (!data.session) return 'check-email';
  return 'ok';
}
export async function signOut() {
  await forgetWatch().catch(() => {});
  return supabase.auth.signOut();
}

export async function createHousehold(pup, me) {
  const { error } = await supabase.rpc('pup_create_household', { p_name: pup, p_display_name: me, p_tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Chicago' });
  if (error) throw new Error(friendly(error));
  await loadHousehold();
}
export async function joinHousehold(code, me) {
  const { error } = await supabase.rpc('pup_join_household', { p_code: code, p_display_name: me });
  if (error) throw new Error(friendly(error));
  await loadHousehold();
}
export async function renamePup(name) {
  const { error } = await supabase.from('pup_households').update({ name }).eq('id', state.household.id);
  if (error) throw new Error(friendly(error));
  set({ household: { ...state.household, name } });
}
export async function setMyName(display_name) {
  const { error } = await supabase.from('pup_members').update({ display_name }).eq('household_id', state.household.id).eq('user_id', state.user.id);
  if (error) throw new Error(friendly(error));
  set({ members: state.members.map((m) => (m.user_id === state.user.id ? { ...m, display_name } : m)) });
}
