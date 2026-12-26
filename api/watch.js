// POST /api/watch { log?: { id, what, at (ms), signaled? } } with Authorization: Bearer <this watch's key>
// Logs something from the Apple Watch and answers with the latest times (ms). The database checks
// the key and does the work (pup_watch in supabase/watch.sql); this pings the other phone.
import { createClient } from '@supabase/supabase-js';
import { hasPushKeys, sendTo, SUPABASE_URL, SUPABASE_KEY } from './_push.js';

const ms = (t) => (t ? new Date(t).getTime() : null);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  const key = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (!key) return res.status(401).json({ error: 'No key.' });
  let log = null;
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    if (body.log) log = { id: String(body.log.id), what: String(body.log.what), at: new Date(Number(body.log.at)).toISOString(), ...(typeof body.log.signaled === 'boolean' ? { signaled: body.log.signaled } : {}) };
  } catch {
    return res.status(400).json({ error: 'That log couldn’t be read.' });
  }
  const db = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
  const { data, error } = await db.rpc('pup_watch', { p_key: key, p_log: log });
  // 22xxx: a malformed id or time, which won't get better by retrying.
  if (error) return res.status(/^22/.test(error.code || '') ? 400 : 503).json({ error: 'Not saved.' });
  if (data.error) return res.status(data.error === 'key' ? 401 : 400).json({ error: data.error });
  const { ping } = data;
  if (ping && ping.subs.length && hasPushKeys()) {
    await sendTo(ping.subs, { title: ping.title, body: ping.body, tag: ping.tag, url: '/#home' }).catch((e) => console.log('ping failed', e.message));
  }
  res.status(200).json({ pup: data.pup, pee: ms(data.pee), poop: ms(data.poop), meal: ms(data.meal), walk: ms(data.walk), sleep: ms(data.sleep), crate: ms(data.crate), woke: ms(data.woke), due: ms(data.due) });
}
