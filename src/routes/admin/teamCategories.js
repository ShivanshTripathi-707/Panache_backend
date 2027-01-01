/** Admin: team categories */
import { Router } from 'express';
import * as controller from '../../controllers/admin/teamCategories.js';

const router = Router();

router.post('/team-categories', controller.create);
router.put('/team-categories/:id', controller.update);
router.delete('/team-categories/:id', controller.remove);

export default router;
