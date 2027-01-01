/** Admin: public queries */
import { Router } from 'express';
import * as controller from '../../controllers/admin/queries.js';

const router = Router();

router.get('/queries', controller.list);
router.patch('/queries/:id', controller.setStatus);
router.delete('/queries/:id', controller.remove);

export default router;
