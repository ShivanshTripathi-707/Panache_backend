/** POST /webhook/faculty */
import { Router } from 'express';
import * as controller from '../../controllers/webhook/googleForm.js';

const router = Router();

router.post('/faculty', controller.submit);

export default router;
