import express, { Router } from 'express';
import * as controller from '../../controllers/faculty/replacements.js';

const router = Router();

router.get('/replacements', controller.list);
// the only large body in the API: a 5 MB image as base64 (parsed AFTER the login check)
router.post('/replacements', express.json({ limit: '8mb' }), controller.create);

export default router;
