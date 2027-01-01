/** GET /leaderboard/board : every entry with its marks, day-wise and overall ranks (panel only). */
import wrap from '../../utils/wrap.js';
import { boardPayload } from '../../services/leaderboardService.js';

export const board = wrap(async (req, res) => {
  res.set('Cache-Control', 'no-store').json(await boardPayload());
});
