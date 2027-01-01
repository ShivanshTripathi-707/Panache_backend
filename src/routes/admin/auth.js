/** POST /admin/login (3 attempts per IP) */
import { Router } from 'express';
import * as controller from '../../controllers/admin/auth.js';
import { guard } from '../../middleware/rateLimiter.js';

const router = Router();

router.post('/login', guard('admin_login', 'ip'), controller.login);

export default router;
