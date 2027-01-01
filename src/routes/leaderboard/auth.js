/** POST /leaderboard/login (faculty email or fixed ID) */
import { Router } from 'express';
import * as controller from '../../controllers/leaderboard/auth.js';
import { guard } from '../../middleware/rateLimiter.js';

const router = Router();

router.post('/login', guard('lb_login'), controller.login);

export default router;
