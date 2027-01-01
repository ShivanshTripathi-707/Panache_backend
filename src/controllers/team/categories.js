/** GET /team/categories : categories for the team panel dropdown (cached). */
import wrap from '../../utils/wrap.js';
import { getTeamCategories } from '../../utils/cache.js';

export const list = wrap(async (req, res) => res.json(await getTeamCategories()));
