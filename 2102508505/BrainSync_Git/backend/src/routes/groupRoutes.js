import express from 'express';
import * as groupController from '../controllers/groupController.js';
import { requireAuth, optionalAuth } from '../middlewares/auth.js';

const router = express.Router();

router.get('/', optionalAuth, groupController.listGroups);
router.post('/', requireAuth, groupController.createGroup);
router.post('/join-code', requireAuth, groupController.joinGroupByCode);
router.get('/:id', optionalAuth, groupController.getGroupById);
router.post('/:id/join', requireAuth, groupController.joinPublicGroup);
router.post('/:id/leave', requireAuth, groupController.leaveGroup);

export default router;
