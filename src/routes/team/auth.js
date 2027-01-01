/** POST /team/login (3 attempts per email, or per IP for the fixed ID) */
import { Router } from 'express';
import * as controller from '../../controllers/team/auth.js';
import { guard } from '../../middleware/rateLimiter.js';

const router = Router();

router.post('/login', guard('team_login'), controller.login);

export default router;
