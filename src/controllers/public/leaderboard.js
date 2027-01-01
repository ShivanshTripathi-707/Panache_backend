/**
 * GET /public/leaderboard
 * PUBLIC: only rank + name per view (overall, day 1, day 2, day 3). Marks are never included.
 */
import wrap from '../../utils/wrap.js';
import { memo, getSettings } from '../../utils/cache.js';
import { loadBoard, publicViews } from '../../services/leaderboardService.js';

export const get = wrap(async (req, res) => {
  const output = await memo('lb', 10_000, async () => {
    const settings = await getSettings();
    if (!settings.leaderboardPublic) return { visible: false, views: null };   // admin has not published it yet

    const board = await loadBoard();
    return { visible: true, views: publicViews(board.entries) };
  });
  res.set('Cache-Control', 'public, max-age=10').json(output);
});
