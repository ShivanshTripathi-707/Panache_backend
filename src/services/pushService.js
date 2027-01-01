/** Public feed + Web Push. Push is optional: without VAPID keys (or the web-push package) only the feed works. */
import env from '../config/env.js';
import Notification from '../models/Notification.js';
import PushSubscription from '../models/PushSubscription.js';
import { bust } from '../utils/cache.js';

let loading;
const client = () =>
  (loading ??= (async () => {
    const { publicKey, privateKey, subject } = env.push;
    if (!publicKey || !privateKey) return null;
    try {
      const webpush = (await import('web-push')).default;
      webpush.setVapidDetails(subject, publicKey, privateKey);
      return webpush;
    } catch (e) {
      console.error('push disabled:', e.message);
      return null;
    }
  })());

/** Streams matching subscriptions and sends 100 at a time; dead ones are deleted. */
const deliver = async (filter, payload) => {
  const webpush = await client();
  if (!webpush) return;
  const dead = [];
  let batch = [];
  const flush = async () => {
    await Promise.all(batch.map((s) =>
      webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, payload, { TTL: 600, timeout: 10000 }).catch((e) => {
        if (e.statusCode === 404 || e.statusCode === 410) dead.push(s._id);
      })));
    batch = [];
  };
  for await (const sub of PushSubscription.find(filter, 'endpoint keys').lean().cursor()) {
    batch.push(sub);
    if (batch.length === 100) await flush();
  }
  await flush();
  if (dead.length) await PushSubscription.deleteMany({ _id: { $in: dead } });
};

/** Saves to the public feed, then pushes in the background. */
export const notify = async ({ audience, eventId, title, body }, filter = {}) => {
  const notice = await Notification.create({ audience, eventId, title, body });
  bust('notices');
  deliver(filter, JSON.stringify({ title, body, url: '/notifications' })).catch((e) => console.error('push failed:', e.message));
  return notice;
};

let lastBoardAlert = 0;
/** At most one leaderboard alert every 2 minutes, and only while the leaderboard is public. */
export const leaderboardChanged = (isPublic) => {
  if (!isPublic || Date.now() - lastBoardAlert < 120_000) return;
  lastBoardAlert = Date.now();
  notify({ audience: 'LEADERBOARD', title: 'LEADERBOARD UPDATED', body: 'THE STANDINGS HAVE CHANGED. CHECK THE LATEST RANKS.' })
    .catch((e) => console.error('leaderboard alert failed:', e.message));
};
