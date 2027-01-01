/** Team routes, mounted at /team */
import { Router } from 'express';
import authRoutes from './auth.js';
import members from './members.js';
import categories from './categories.js';
import { auth } from '../../middleware/auth.js';

const router = Router();

router.use(authRoutes);
router.use(auth('team'), members, categories);

export default router;
