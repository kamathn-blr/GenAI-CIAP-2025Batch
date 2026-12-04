import express from 'express';
import * as discussionController from '../controllers/discussionController.js';
import { requireAuth } from '../middlewares/auth.js';
import { requireGroupMembership } from '../middlewares/groupAuth.js';

const router = express.Router();

router.get('/group/:groupId', requireAuth, requireGroupMembership, discussionController.listDiscussions);
router.post('/group/:groupId', requireAuth, requireGroupMembership, discussionController.createDiscussion);
router.get('/:id', requireAuth, discussionController.getDiscussionById);
router.post('/:id/replies', requireAuth, discussionController.addReply);
router.post('/:id/replies/:replyId/accept', requireAuth, discussionController.acceptReply);

export default router;
