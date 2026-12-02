// GET /api/push → { publicKey } so a phone can subscribe to notifications.
import { hasPushKeys, publicKey } from './_push.js';

export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!hasPushKeys()) return res.status(500).json({ error: 'Notifications aren’t set up on the server yet.' });
  res.status(200).json({ publicKey: publicKey() });
}
