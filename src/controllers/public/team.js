/** GET /public/team : name, phone and category of every team member (cached). */
import wrap from '../../utils/wrap.js';
import { getTeam } from '../../utils/cache.js';

export const list = wrap(async (req, res) => {
  res.set('Cache-Control', 'public, max-age=60').json(await getTeam());
});
