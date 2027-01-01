import { Router } from 'express';
import * as controller from '../../controllers/public/notifications.js';

const router = Router();

router.get('/public/notifications', controller.list);
router.post('/public/push/subscribe', controller.subscribe);

export default router;
