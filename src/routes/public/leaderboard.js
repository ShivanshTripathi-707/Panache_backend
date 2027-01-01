/** GET /public/leaderboard */
import { Router } from 'express';
import * as controller from '../../controllers/public/leaderboard.js';

const router = Router();

router.get('/public/leaderboard', controller.get);

export default router;
