/** Attendance panel routes, mounted at /attendance */
import { Router } from 'express';
import * as controller from '../../controllers/attendance/index.js';
import * as replacements from '../../controllers/attendance/replacements.js';
import { guard } from '../../middleware/rateLimiter.js';
import { panelAccess, canHandleReplacements } from '../../middleware/panelAccess.js';

const router = Router();

router.post('/login', guard('attendance_login'), controller.login);
router.use(panelAccess('attendance', 'canAccessAttendancePanel'));
router.get('/me', controller.me);
router.get('/events', controller.events);
router.get('/events/:eventId/students', controller.students);
router.put('/events/:eventId/students/:studentId', controller.mark);

router.use('/replacements', canHandleReplacements);
router.get('/replacements', replacements.list);
router.get('/replacements/:id/proof', replacements.proof);
router.post('/replacements/:id/approve', replacements.approve);
router.post('/replacements/:id/reject', replacements.reject);

export default router;
