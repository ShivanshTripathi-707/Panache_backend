/** Leaderboard panel routes, mounted at /leaderboard */
import { Router } from 'express';
import authRoutes from './auth.js';
import board from './board.js';
import marks from './marks.js';
import { auth } from '../../middleware/auth.js';

const router = Router();

router.use(authRoutes);
router.use(auth('leaderboard'), board, marks);

export default router;
