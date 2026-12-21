import express from 'express';
import * as chatController from '../controllers/chatController.js';
import { requireAuth } from '../middlewares/auth.js';
import { requireGroupMembership } from '../middlewares/groupAuth.js';

const router = express.Router();

router.get('/:groupId/messages', requireAuth, requireGroupMembership, chatController.getMessages);
router.post('/:groupId/messages', requireAuth, requireGroupMembership, chatController.sendMessage);

export default router;
