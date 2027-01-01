/** GET /public/notifications (open to everyone) and POST /public/push/subscribe. */
import wrap from '../../utils/wrap.js';
import env from '../../config/env.js';
import Notification from '../../models/Notification.js';
import PushSubscription from '../../models/PushSubscription.js';
import { memo } from '../../utils/cache.js';
import { session } from '../../middleware/auth.js';

// the server POSTs to this address later, so only real browser push services are accepted
const PUSH_HOST = /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;

export const list = wrap(async (req, res) => {
  const items = await memo('notices', 30_000, () => Notification.find({}, 'audience title body sentAt').sort('-sentAt').limit(30).lean());
  res.set('Cache-Control', 'public, max-age=30').json({ items, publicKey: env.push.publicKey || null });
});

export const subscribe = wrap(async (req, res) => {
  const { endpoint, keys } = req.body || {};
  let url;
  try { url = new URL(endpoint); } catch { url = null; }
  if (url?.protocol !== 'https:' || !PUSH_HOST.test(url.hostname) || typeof keys?.p256dh !== 'string' || typeof keys?.auth !== 'string') {
    return res.status(400).json({ message: 'Invalid subscription.' });
  }
  const student = session(req, 'student');
  await PushSubscription.updateOne(
    { endpoint: url.href },
    { keys: { p256dh: keys.p256dh, auth: keys.auth }, ...(student && { studentId: student.id }) },
    { upsert: true },
  );
  res.status(201).json({ ok: true });
});
