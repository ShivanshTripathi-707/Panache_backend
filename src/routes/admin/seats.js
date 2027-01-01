/** Admin seats per event per department */
import { Router } from 'express';
import * as controller from '../../controllers/admin/seats.js';

const router = Router();

router.get('/seats/:eventId', controller.list);
router.put('/seats/:eventId', controller.save);

export default router;
