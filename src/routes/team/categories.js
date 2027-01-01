/** GET /team/categories */
import { Router } from 'express';
import * as controller from '../../controllers/team/categories.js';
import { create } from '../../controllers/admin/teamCategories.js';

const router = Router();

router.get('/categories', controller.list);
router.post('/categories', create);

export default router;
