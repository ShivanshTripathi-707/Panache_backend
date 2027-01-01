/** GET /faculty/events/:eventId/teams?q= : search by Team ID or team name (teams of every department). */
import mongoose from 'mongoose';
import wrap from '../../utils/wrap.js';
import { searchTeams } from '../../services/teamService.js';

export const search = wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.eventId)) return res.status(400).json({ message: 'Invalid event.' });
  res.json(await searchTeams(req.params.eventId, String(req.query.q || '').slice(0, 60)));
});
