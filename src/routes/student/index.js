/** Student routes, mounted at /student */
import { Router } from 'express';
import authRoutes from './auth.js';
import dashboard from './dashboard.js';

const router = Router();

router.use(authRoutes, dashboard);

export default router;
