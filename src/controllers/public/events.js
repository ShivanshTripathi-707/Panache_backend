/** GET /events : all events (cached). */
import wrap from '../../utils/wrap.js';
import { getEvents } from '../../utils/cache.js';

export const list = wrap(async (req, res) => {
  res.set('Cache-Control', 'public, max-age=60').json(await getEvents());
});
