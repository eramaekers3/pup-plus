// Shared setup for pup+'s server routes. The server never holds the database service key:
// it only sends Web Push messages to phones the database hands it.
import webpush from 'web-push';
import { isApns, sendApns } from './_apns.js';

const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY } = process.env;
export const SUPABASE_URL = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
export const SUPABASE_KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
export const hasPushKeys = () => !!(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY);
export const publicKey = () => VAPID_PUBLIC_KEY;

const clip = (s, n) => String(s || '').slice(0, n);

/** Sends one note to each phone. Returns { sent, gone: [endpoints the phone dropped] }. */
export async function sendTo(subs, note) {
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'https://pup-plus.vercel.app', VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
  const payload = JSON.stringify({ title: clip(note.title, 80), body: clip(note.body, 160), url: note.url || '/', tag: clip(note.tag || 'pup', 30) });
  const all = subs || [];
  const apple = await sendApns(all.filter(isApns), { title: clip(note.title, 80), body: clip(note.body, 160), url: note.url, tag: clip(note.tag || 'pup', 30) }, 900);
  const gone = [...apple.gone];
  const results = await Promise.all(
    all.filter((s) => !isApns(s)).map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 900, urgency: 'high' });
        return 1;
      } catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) gone.push(s.endpoint);
        else console.log('push failed', e.statusCode || e.message);
        return 0;
      }
    })
  );
  return { sent: results.reduce((a, b) => a + b, apple.sent), gone };
}
