
import { Router } from 'express'
import { createAnalysisController } from '../controllers/analysisController.js'
import { createHealthController } from '../controllers/healthController.js'
import { getLanguages } from '../controllers/languagesController.js'
import { receiveDebugWebhook } from '../controllers/webhookController.js'
import { apiKeyAuth } from '../middleware/apiKeyAuth.js'
import { createAnalysisRateLimiter, createAnalysisRateLimiter as createWebhookRateLimiter } from '../middleware/rateLimiters.js'
import { validateAnalysisRequest } from '../middleware/validateAnalysisRequest.js'

export function createApiRouter({ config, geminiService }) {
  const router = Router()
  const requireApiKey = apiKeyAuth(config.appApiKey)
  const analysisLimiter = createAnalysisRateLimiter(config)
  const webhookLimiter = createWebhookRateLimiter(config)

  router.get('/health', createHealthController(config))
  router.get('/languages', requireApiKey, getLanguages)

  router.post(
    '/debug',
    requireApiKey,
    analysisLimiter,
    validateAnalysisRequest('debug', config),
    createAnalysisController(geminiService, 'debug'),
  )

  router.post(
    '/explain',
    requireApiKey,
    analysisLimiter,
    validateAnalysisRequest('explain', config),
    createAnalysisController(geminiService, 'explain'),
  )

  router.post(
    '/webhooks/debug-completed',
    requireApiKey,
    webhookLimiter,
    receiveDebugWebhook,
  )

  return router
}
