/** Public routes (no login needed). */
import { Router } from 'express';
import departments from './departments.js';
import events from './events.js';
import team from './team.js';
import leaderboard from './leaderboard.js';
import queries from './queries.js';
import notifications from './notifications.js';

const router = Router();

router.use(departments, events, team, leaderboard, queries, notifications);

export default router;
