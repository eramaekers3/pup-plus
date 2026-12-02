// POST /api/tick — called every minute by the database (pg_cron → pup_tick) with meal reminders
// that are due. Body: { notes: [{ title, body, tag, url, subs: [...] }] }. Guarded by CRON_SECRET.
import { hasPushKeys, sendTo } from './_push.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: 'Not allowed.' });
  if (!hasPushKeys()) return res.status(500).json({ error: 'No push keys.' });
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  let sent = 0;
  for (const n of body.notes || []) sent += (await sendTo(n.subs, n)).sent;
  res.status(200).json({ sent });
}
