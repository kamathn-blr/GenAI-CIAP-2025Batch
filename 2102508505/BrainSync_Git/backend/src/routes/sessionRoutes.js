import express from 'express';
import * as sessionController from '../controllers/sessionController.js';
import { requireAuth, optionalAuth } from '../middlewares/auth.js';

const router = express.Router();

router.get('/', optionalAuth, sessionController.listSessions);
router.post('/', requireAuth, sessionController.createSession);
router.post('/:id/rsvp', requireAuth, sessionController.rsvpSession);

export default router;
