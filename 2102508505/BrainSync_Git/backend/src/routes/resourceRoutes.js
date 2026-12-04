import express from 'express';
import * as resourceController from '../controllers/resourceController.js';
import { requireAuth, optionalAuth } from '../middlewares/auth.js';
import { upload } from '../middlewares/upload.js';

const router = express.Router();

router.get('/', optionalAuth, resourceController.listResources);
router.post('/', requireAuth, upload.single('file'), resourceController.uploadResource);
router.post('/:id/vote', requireAuth, resourceController.voteResource);
router.get('/:id/download', requireAuth, resourceController.downloadResource);

export default router;
