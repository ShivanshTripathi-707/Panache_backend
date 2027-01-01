/** Admin students */
import { Router } from 'express';
import * as controller from '../../controllers/admin/students.js';
import * as welcome from '../../controllers/admin/welcome.js';

const router = Router();

router.get('/students/welcome-emails', welcome.status);
router.post('/students/welcome-emails', welcome.send);
router.put('/students/:id', controller.update);
router.delete('/students/:id', controller.remove);
router.patch('/students/:id/shift', controller.shift);
router.get('/shifts', controller.shiftHistory);

export default router;
