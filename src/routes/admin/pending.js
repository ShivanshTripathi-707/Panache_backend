/** Admin: Google Form faculty waiting for approval */
import { Router } from 'express';
import * as controller from '../../controllers/admin/pending.js';

const router = Router();

router.post('/pending/:id/approve', controller.approve);
router.delete('/pending/:id', controller.reject);

export default router;
