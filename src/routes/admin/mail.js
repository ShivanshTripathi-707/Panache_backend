/** POST /admin/mail/test */
import { Router } from 'express';
import * as controller from '../../controllers/admin/mail.js';

const router = Router();

router.post('/mail/test', controller.test);

export default router;
