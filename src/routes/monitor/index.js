/** Monitoring dashboard routes, mounted at /monitor. Data routes are GET only. */
import { Router } from 'express';
import * as controller from '../../controllers/monitor/index.js';
import { auth } from '../../middleware/auth.js';
import { guard } from '../../middleware/rateLimiter.js';

const router = Router();

router.post('/login', guard('monitor_login', 'ip'), controller.login);
router.use(auth('monitor'));
router.get('/summary', controller.summary);
router.get('/activity', controller.activity);
router.get('/removed', controller.removed);

export default router;
