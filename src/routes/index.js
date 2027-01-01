/** Every API route, mounted under /api/v1 by app.js */
import { Router } from 'express';
import publicRoutes from './public/index.js';
import student from './student/index.js';
import faculty from './faculty/index.js';
import team from './team/index.js';
import admin from './admin/index.js';
import leaderboard from './leaderboard/index.js';
import attendance from './attendance/index.js';
import monitor from './monitor/index.js';
import { logout } from '../controllers/logout.js';

const router = Router();

router.use(publicRoutes);
router.use('/student', student);
router.use('/faculty', faculty);
router.use('/team', team);
router.use('/admin', admin);
router.use('/leaderboard', leaderboard);
router.use('/attendance', attendance);
router.use('/monitor', monitor);

// One logout for every panel
router.post('/logout', logout);

export default router;
