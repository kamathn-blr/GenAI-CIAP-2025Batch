import { Buffer } from 'node:buffer'
import { timingSafeEqual } from 'node:crypto'

function matchesSecret(supplied, expected) {
  const suppliedBuffer = Buffer.from(supplied)
  const expectedBuffer = Buffer.from(expected)
  return suppliedBuffer.length === expectedBuffer.length
    && timingSafeEqual(suppliedBuffer, expectedBuffer)
}

export function apiKeyAuth(configuredKey) {
  return function requireApiKey(req, res, next) {
    if (!configuredKey) {
      return res.status(503).json({
        success: false,
        error: {
          code: 'API_KEY_NOT_CONFIGURED',
          message: 'Server API key authentication is not configured.',
          requestId: req.requestId,
        },
      })
    }

    const suppliedKey = req.get('x-api-key') || ''
    if (!matchesSecret(suppliedKey, configuredKey)) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'A valid server API key is required.',
          requestId: req.requestId,
        },
      })
    }
    return next()
  }
}
