import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { requireAuth, requireWebSession } from '../middleware/auth.js';
import { generateEstimate, getEstimate } from '../controllers/estimateController.js';
import {
  deleteProject,
  getProject,
  getProjects,
  saveProject,
  updateProject,
} from '../controllers/projectController.js';
import { chatWithAssistant } from '../controllers/aiController.js';
import {
  deleteWebhookHandler,
  estimateCompletedWebhookHandler,
  getWebhookLogsHandler,
  listWebhooksHandler,
  registerWebhookHandler,
  testWebhookHandler,
} from '../controllers/webhookController.js';
import {
  createKey,
  getComponentCatalogue,
  healthCheck,
  initWebSession,
  listKeys,
  revokeKey,
} from '../controllers/systemController.js';

const router = Router();

const aiLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  max: env.aiRateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many AI requests. Please wait before trying again.',
    },
  },
});

const sessionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many session requests. Please try again later.',
    },
  },
});

// Public health & bootstrap routes
router.get('/health', healthCheck);
router.post('/session', sessionLimiter, initWebSession);
router.get('/catalogue', getComponentCatalogue);

// Protected Estimator & Project routes
router.post('/estimate', requireAuth, aiLimiter, generateEstimate);
router.get('/estimate/:id', requireAuth, getEstimate);

router.get('/projects', requireAuth, getProjects);
router.get('/projects/:id', requireAuth, getProject);
router.post('/projects', requireAuth, saveProject);
router.put('/projects/:id', requireAuth, updateProject);
router.delete('/projects/:id', requireAuth, deleteProject);

// Protected AI Assistant route
router.post('/ai/chat', requireAuth, aiLimiter, chatWithAssistant);

// Protected Webhook routes
router.post('/webhooks/register', requireAuth, registerWebhookHandler);
router.get('/webhooks', requireAuth, listWebhooksHandler);
router.delete('/webhooks/:id', requireAuth, deleteWebhookHandler);
router.get('/webhooks/logs', requireAuth, getWebhookLogsHandler);
router.post('/webhooks/test', requireAuth, testWebhookHandler);
router.post('/webhooks/estimate-completed', requireAuth, estimateCompletedWebhookHandler);

// Protected API Key management routes
router.get('/keys', requireAuth, listKeys);
router.post('/keys', requireAuth, requireWebSession, createKey);
router.delete('/keys/:id', requireAuth, requireWebSession, revokeKey);

export default router;
