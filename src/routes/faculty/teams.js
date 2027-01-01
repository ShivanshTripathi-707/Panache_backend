import { Router } from 'express';
import * as controller from '../../controllers/faculty/teams.js';

const router = Router();

router.get('/events/:eventId/teams', controller.search);

export default router;
