/** GET /leaderboard/board */
import { Router } from 'express';
import * as controller from '../../controllers/leaderboard/board.js';

const router = Router();

router.get('/board', controller.board);

export default router;
