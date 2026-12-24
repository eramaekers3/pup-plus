// Notifications on this phone (meal reminders and pings when the other person logs something).
// On iPhone this only works once pup+ is added to the Home Screen.
import { supabase } from '../supabase.js';
import { isNative, nativePush } from './native.js';

export const pushSupported = () => isNative || typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

const b64ToBytes = (b64) => {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

export async function currentSubscription() {
  if (isNative) return (await nativePush.state()) === 'on' ? { endpoint: nativePush.address() } : null;
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}

async function save(j) {
  const { data } = await supabase.auth.getUser();
  const { error: e2 } = await supabase.from('push_subscriptions').upsert(
    {
      endpoint: j.endpoint,
      user_id: data.user.id,
      p256dh: j.keys.p256dh,
      auth: j.keys.auth,
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Chicago',
      user_agent: navigator.userAgent.slice(0, 200),
      app: 'pup',
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'endpoint' }
  );
  if (e2) throw new Error('Couldn’t save this phone. Try again.');
}

export async function enablePush() {
  if (isNative) {
    const phone = await nativePush.enable();
    if (!phone) throw new Error('Notifications are blocked. Turn them on in Settings → Notifications → pup+.');
    await save({ endpoint: phone.endpoint, keys: phone });
    return true;
  }
  if (!pushSupported()) throw new Error(isStandalone() ? 'This phone can’t do notifications.' : 'Add pup+ to your Home Screen first (Share → Add to Home Screen), then turn these on from there.');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Notifications are blocked. Turn them on in Settings → Notifications → pup+.');
  const reg = (await navigator.serviceWorker.getRegistration()) || (await navigator.serviceWorker.register('/sw.js'));
  await navigator.serviceWorker.ready;
  const res = await fetch('/api/push');
  const { publicKey, error } = await res.json();
  if (!publicKey) throw new Error(error || 'Notifications aren’t set up on the server.');
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) });
  await save(sub.toJSON());
  return true;
}

export async function disablePush() {
  const sub = await currentSubscription();
  if (!sub) return;
  await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
  if (isNative) nativePush.forget();
  else await sub.unsubscribe();
}

/* ---------- Partner pings ---------- */
// After you log something, the other phone gets a short ping. Logs made close together
// (pee, then a treat) are sent as one.
let queue = [];
let timer = null;
export function pingPartner(title, body, tag = 'activity') {
  if (!supabase) return;
  queue.push({ title, body, tag });
  clearTimeout(timer);
  timer = setTimeout(flush, 2500);
}
async function flush() {
  const items = queue;
  queue = [];
  if (!items.length) return;
  const last = items[items.length - 1];
  const note = items.length === 1 ? last : { title: last.title, body: items.map((i) => i.body).filter(Boolean).slice(-3).join(' · '), tag: last.tag };
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session && data.session.access_token;
    if (!token) return;
    await fetch('/api/notify', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(note), keepalive: true });
  } catch {
    /* a missed ping is fine */
  }
}
