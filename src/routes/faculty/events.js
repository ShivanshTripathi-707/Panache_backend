/** Faculty events + players of an event */
import { Router } from 'express';
import * as controller from '../../controllers/faculty/events.js';

const router = Router();

router.get('/events', controller.list);
router.get('/events/:eventId/players', controller.players);

export default router;
