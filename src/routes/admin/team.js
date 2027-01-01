/** Admin: team members */
import { Router } from 'express';
import * as controller from '../../controllers/admin/team.js';

const router = Router();

router.post('/team-members', controller.create);
router.delete('/team-members/:id', controller.remove);

export default router;
