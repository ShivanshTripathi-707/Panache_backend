/** POST /faculty/login */
import { Router } from 'express';
import * as controller from '../../controllers/faculty/auth.js';
import { guard } from '../../middleware/rateLimiter.js';

const router = Router();

router.post('/login', guard('faculty_login'), controller.login);

export default router;
