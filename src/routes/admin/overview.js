/** GET /admin/overview */
import { Router } from 'express';
import * as controller from '../../controllers/admin/overview.js';

const router = Router();

router.get('/overview', controller.overview);

export default router;
