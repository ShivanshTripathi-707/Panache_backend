/** GET /events */
import { Router } from 'express';
import * as controller from '../../controllers/public/events.js';

const router = Router();

router.get('/events', controller.list);

export default router;
