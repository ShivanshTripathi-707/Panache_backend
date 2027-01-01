/** Admin routes, mounted at /admin. Everything after login needs the admin role. */
import { Router } from 'express';
import authRoutes from './auth.js';
import overview from './overview.js';
import departments from './departments.js';
import events from './events.js';
import seats from './seats.js';
import faculties from './faculties.js';
import pending from './pending.js';
import students from './students.js';
import team from './team.js';
import teamCategories from './teamCategories.js';
import settings from './settings.js';
import mail from './mail.js';
import queries from './queries.js';
import control from './control.js';
import { auth } from '../../middleware/auth.js';

const router = Router();

router.use(authRoutes);
router.use(auth('admin'), overview, departments, events, seats, faculties, pending, students, team, teamCategories, settings, mail, queries, control);

export default router;
