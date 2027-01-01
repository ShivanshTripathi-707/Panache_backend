/** GET /public/team */
import { Router } from 'express';
import * as controller from '../../controllers/public/team.js';

const router = Router();

router.get('/public/team', controller.list);

export default router;
