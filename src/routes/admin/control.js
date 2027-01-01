import { Router } from 'express';
import * as control from '../../controllers/admin/control.js';

const router = Router();

router.get('/deleted-students', control.deletedStudents);
router.get('/event-teams', control.teams);
router.post('/notifications', control.announce);
router.delete('/notifications/:id', control.removeNotice);

export default router;
