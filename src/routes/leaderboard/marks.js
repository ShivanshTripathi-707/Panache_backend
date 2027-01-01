/** Day-wise breakdown, totals and elimination, for a department */
import { Router } from 'express';
import * as controller from '../../controllers/leaderboard/marks.js';

const router = Router();

router.patch('/departments/:id/breakdown', controller.setRow);
router.put('/departments/:id/marks', controller.setMarks());
router.patch('/departments/:id/eliminate', controller.setEliminated());

export default router;
