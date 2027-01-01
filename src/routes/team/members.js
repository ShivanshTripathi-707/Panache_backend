/** Team members */
import { Router } from 'express';
import * as controller from '../../controllers/team/members.js';

const router = Router();

router.get('/members', controller.list);
router.post('/members', controller.create);
router.post('/members/bulk', controller.bulkCreate);
router.delete('/members/:id', controller.remove);

export default router;
