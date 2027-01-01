/** POST /student/login */
import { Router } from 'express';
import * as controller from '../../controllers/student/auth.js';
import { guard } from '../../middleware/rateLimiter.js';

const router = Router();

router.post('/login', guard('student_login'), controller.login);

export default router;
