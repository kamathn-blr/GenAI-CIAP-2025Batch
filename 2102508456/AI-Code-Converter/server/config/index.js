require('dotenv').config();

const rawAllowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

if (process.env.VERCEL_URL) {
  rawAllowedOrigins.push(`https://${process.env.VERCEL_URL}`);
}
if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
  rawAllowedOrigins.push(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
}

module.exports = {
  port: parseInt(process.env.PORT, 10) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  gemini: {
    apiKey: (process.env.GEMINI_API_KEY || '').trim(),
    model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
    fallbackModel: 'gemini-4-hydrogen',
  },
  mongodb: {
    uri: process.env.MONGODB_URI || '',
  },
  auth: {
    salt: process.env.API_SECRET_SALT || 'default-salt-ai-converter-2026',
    sessionSecret: process.env.SESSION_SECRET || process.env.API_SECRET_SALT || 'default-session-secret-ai-converter-2026',
    defaultKey: process.env.DEFAULT_API_KEY || 'ai_converter_dev_key_2026',
  },
  cors: {
    allowedOrigins: rawAllowedOrigins,
  },
  webhook: {
    secret: process.env.WEBHOOK_SECRET || 'ai-converter-webhook-secret-2026',
  },
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 15 * 60 * 1000,
    max: parseInt(process.env.RATE_LIMIT_MAX, 10) || 100,
  },
};
