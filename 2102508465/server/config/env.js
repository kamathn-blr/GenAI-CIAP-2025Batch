
const DEFAULT_CORS_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]

export function createConfig(source = process.env) {
  const port = Number.parseInt(source.PORT || '5000', 10)

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be a valid TCP port between 1 and 65535.')
  }

  const corsOrigins = source.CORS_ORIGINS === undefined
    ? DEFAULT_CORS_ORIGINS
    : source.CORS_ORIGINS.split(',').map((origin) => origin.trim()).filter(Boolean)

  return {
    port,
    nodeEnv: source.NODE_ENV || 'development',
    geminiApiKey: (source.GEMINI_API_KEY || '').trim(),
    geminiModel: (source.GEMINI_MODEL || 'gemini-3.8-flash').trim(),
    appApiKey: (source.APP_API_KEY || '').trim(),
    corsOrigins,
    maxRequestBytes: 256 * 1024,
    maxCodeLength: 100_000,
    maxErrorLength: 10_000,
    geminiTimeoutMs: 45_000,
    apiRateLimitWindowMs: 15 * 60 * 1000,
    apiRateLimit: 120,
    analysisRateLimitWindowMs: 60 * 1000,
    analysisRateLimit: 10,
  }
}
