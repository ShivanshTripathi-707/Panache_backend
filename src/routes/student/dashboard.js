/** GET /student/me */
import { Router } from 'express';
import * as controller from '../../controllers/student/dashboard.js';
import { auth } from '../../middleware/auth.js';

const router = Router();

router.get('/me', auth('student'), controller.me);

export default router;
