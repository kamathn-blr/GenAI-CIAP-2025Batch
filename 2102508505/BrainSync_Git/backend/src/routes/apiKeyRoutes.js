import { Router } from 'express';
import {
  createApiKey,
  getApiKeys,
  revokeApiKey,
  deleteApiKey,
} from '../controllers/apiKeyController.js';
import { authenticateUser } from '../middlewares/auth.js';

const router = Router();

// API key generation & management requires active student/admin session
router.use(authenticateUser);

router.post('/', createApiKey);
router.get('/', getApiKeys);
router.patch('/:id/revoke', revokeApiKey);
router.delete('/:id', deleteApiKey);

export default router;
