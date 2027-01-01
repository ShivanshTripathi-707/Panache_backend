/** GET /departments */
import { Router } from 'express';
import * as controller from '../../controllers/public/departments.js';

const router = Router();

router.get('/departments', controller.list);

export default router;
