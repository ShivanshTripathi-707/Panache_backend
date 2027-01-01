/** Admin departments */
import { Router } from 'express';
import * as controller from '../../controllers/admin/departments.js';

const router = Router();

router.post('/departments', controller.create);
router.put('/departments/:id', controller.update);
router.delete('/departments/:id', controller.remove);

export default router;
