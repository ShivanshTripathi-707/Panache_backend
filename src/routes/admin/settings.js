/** Admin switches */
import { Router } from 'express';
import * as controller from '../../controllers/admin/settings.js';

const router = Router();

router.patch('/settings/registration', controller.setRegistration);
router.patch('/settings/leaderboard', controller.setLeaderboard);

router.patch('/settings/editable', controller.setEditable);
router.patch('/settings/replacement', controller.setReplacement);
router.put('/settings/terms', controller.setTerms);

export default router;
