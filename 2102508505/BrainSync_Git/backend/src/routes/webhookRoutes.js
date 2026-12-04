import { Router } from 'express';
import {
  createWebhook,
  getWebhooks,
  getWebhookById,
  updateWebhook,
  deleteWebhook,
  testWebhookDelivery,
  getWebhookDeliveries,
} from '../controllers/webhookController.js';
import { authenticateApiKeyOrJwt } from '../middlewares/apiKeyAuth.js';

const router = Router();

router.use(authenticateApiKeyOrJwt);

router.post('/', createWebhook);
router.get('/', getWebhooks);
router.get('/:id', getWebhookById);
router.put('/:id', updateWebhook);
router.delete('/:id', deleteWebhook);
router.post('/:id/test', testWebhookDelivery);
router.get('/:id/deliveries', getWebhookDeliveries);

export default router;
