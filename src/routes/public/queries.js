/** POST /public/queries (limited to 5 successful submissions / 15 min / IP) */
import { Router } from 'express';
import * as controller from '../../controllers/public/queries.js';
import { queryLimiter } from '../../middleware/rateLimiter.js';

const router = Router();

router.post('/public/queries', queryLimiter, controller.create);

export default router;
