/** Faculty routes, mounted at /faculty. Login is open; everything else needs the live session. */
import { Router } from 'express';
import authRoutes from './auth.js';
import events from './events.js';
import students from './students.js';
import deleted from './deleted.js';
import teams from './teams.js';
import replacements from './replacements.js';
import * as sessionController from '../../controllers/faculty/session.js';
import { facultySession, requireTerms } from '../../middleware/facultySession.js';

const router = Router();

router.use(authRoutes);
router.use(facultySession);
router.get('/me', sessionController.me);
router.post('/terms/accept', sessionController.accept);
router.use(requireTerms, events, students, deleted, teams, replacements);

export default router;
