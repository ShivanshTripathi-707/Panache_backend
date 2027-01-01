/** Admin events */
import { Router } from 'express';
import * as controller from '../../controllers/admin/events.js';

const router = Router();

router.post('/events', controller.create);
router.put('/events/:id', controller.update);
router.delete('/events/:id', controller.remove);

export default router;
