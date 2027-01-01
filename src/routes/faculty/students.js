/** Faculty students (register, list, edit name, remove from an event) */
import { Router } from 'express';
import * as controller from '../../controllers/faculty/students.js';

const router = Router();

router.post('/events/:eventId/students', controller.register);
router.get('/students', controller.list);
router.put('/students/:id', controller.update);
router.delete('/students/:id/events/:eventId', controller.removeFromEvent);

export default router;
