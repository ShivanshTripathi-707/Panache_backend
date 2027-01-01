/** Admin faculty. The fixed path /leaderboard-access must stay above /:id. */
import { Router } from 'express';
import * as controller from '../../controllers/admin/faculties.js';

const router = Router();

router.post('/faculties/bulk', controller.bulkCreate);
router.put('/faculties/leaderboard-access', controller.leaderboardAccess);
router.put('/faculties/:id/permissions', controller.permissions);
router.put('/faculties/:id', controller.update);
router.delete('/faculties/:id', controller.remove);
router.post('/faculties/:id/resend-welcome', controller.resendWelcome);

router.post('/faculties/:id/clear-session', controller.clearSession);

export default router;
