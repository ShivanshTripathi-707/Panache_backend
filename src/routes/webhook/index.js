/** Webhook routes, mounted at /webhook */
import { Router } from 'express';
import googleForm from './googleForm.js';

const router = Router();

router.use(googleForm);

export default router;
