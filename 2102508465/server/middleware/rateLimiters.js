import rateLimit from 'express-rate-limit'

function createHandler(code, message) {
  return (req, res) => {
    res.status(429).json({
      success: false,
      error: { code, message, requestId: req.requestId },
    })
  }
}

export function createApiRateLimiter(config) {
  return rateLimit({
    windowMs: config.apiRateLimitWindowMs,
    limit: config.apiRateLimit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: createHandler('RATE_LIMITED', 'Too many requests. Please wait before trying again.'),
  })
}

export function createAnalysisRateLimiter(config) {
  return rateLimit({
    windowMs: config.analysisRateLimitWindowMs,
    limit: config.analysisRateLimit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: createHandler('ANALYSIS_RATE_LIMITED', 'Too many analysis requests. Please wait before trying again.'),
  })
}
