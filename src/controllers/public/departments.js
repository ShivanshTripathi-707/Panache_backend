/** GET /departments : the department list (cached, used by dropdowns). */
import wrap from '../../utils/wrap.js';
import { getDepartments } from '../../utils/cache.js';

export const list = wrap(async (req, res) => {
  res.set('Cache-Control', 'public, max-age=60').json(await getDepartments());
});
