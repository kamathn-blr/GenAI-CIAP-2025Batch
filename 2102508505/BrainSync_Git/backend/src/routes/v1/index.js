import { Router } from 'express';
import {
  listV1Resources,
  getV1ResourceById,
  createV1Resource,
  deleteV1Resource,
  listV1Groups,
  getV1GroupById,
  listV1Sessions,
  getV1Stats,
  v1AiExplain,
  v1AiSummarize,
  v1AiQuiz,
} from '../../controllers/v1Controller.js';
import { authenticateApiKeyOrJwt, requireScope } from '../../middlewares/apiKeyAuth.js';
import apiKeyRoutes from '../apiKeyRoutes.js';
import webhookRoutes from '../webhookRoutes.js';

const router = Router();

// Public / Ping endpoint for API v1
router.get('/', (req, res) => {
  res.status(200).json({
    name: 'BrainSync Platform REST API v1',
    version: '1.0.0',
    documentation: '/api-docs',
    endpoints: {
      resources: '/api/v1/resources',
      groups: '/api/v1/groups',
      sessions: '/api/v1/study-sessions',
      ai: {
        explain: '/api/v1/ai/explain',
        summarize: '/api/v1/ai/summarize',
        quiz: '/api/v1/ai/quiz',
      },
      webhooks: '/api/v1/webhooks',
      api_keys: '/api/v1/api-keys',
      stats: '/api/v1/stats',
    },
    authentication: {
      type: 'API Key Header or JWT Bearer',
      header: 'X-API-Key: bs_live_...',
      format: 'bs_live_<32_hex_chars>',
    },
  });
});

// Platform stats
router.get('/stats', getV1Stats);

// -----------------------------------------------------------------------------
// Authenticated API v1 routes (Requires X-API-Key or Bearer JWT)
// -----------------------------------------------------------------------------
router.use(authenticateApiKeyOrJwt);

// Resources
router.get('/resources', requireScope('read'), listV1Resources);
router.get('/resources/:id', requireScope('read'), getV1ResourceById);
router.post('/resources', requireScope('write'), createV1Resource);
router.delete('/resources/:id', requireScope('write'), deleteV1Resource);

// Groups
router.get('/groups', requireScope('read'), listV1Groups);
router.get('/groups/:id', requireScope('read'), getV1GroupById);

// Study Sessions
router.get('/study-sessions', requireScope('read'), listV1Sessions);

// AI Academic Endpoints
router.post('/ai/explain', requireScope('read'), v1AiExplain);
router.post('/ai/summarize', requireScope('read'), v1AiSummarize);
router.post('/ai/quiz', requireScope('read'), v1AiQuiz);

// Subrouters for API Keys and Webhooks management
router.use('/api-keys', apiKeyRoutes);
router.use('/webhooks', webhookRoutes);

export default router;
