/** GET /faculty/deleted */
import { Router } from 'express';
import * as controller from '../../controllers/faculty/deleted.js';

const router = Router();

router.get('/deleted', controller.list);

export default router;
