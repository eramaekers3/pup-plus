// POST /api/notify { title, body, tag } with Authorization: Bearer <Supabase session token>
// Pings the other people in your household ("Ethan took Bear out"). The database decides who
// those people are (pup_partner_subs runs as you, so you can only reach your own household).
import { createClient } from '@supabase/supabase-js';
import { hasPushKeys, sendTo, SUPABASE_URL, SUPABASE_KEY } from './_push.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  if (!hasPushKeys()) return res.status(200).json({ sent: 0 });
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return res.status(401).json({ error: 'Sign in first.' });
  const db = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data: subs, error } = await db.rpc('pup_partner_subs');
  if (error) return res.status(401).json({ error: 'Sign in again.' });
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const { sent, gone } = await sendTo(subs, { title: body.title, body: body.body, tag: body.tag || 'activity', url: '/#home' });
  await Promise.all(gone.map((endpoint) => db.rpc('pup_drop_sub', { p_endpoint: endpoint })));
  res.status(200).json({ sent });
}
