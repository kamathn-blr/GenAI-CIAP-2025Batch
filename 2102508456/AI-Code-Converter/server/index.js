require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
const config = require('./config');

const { convert, explain, optimize } = require('./routes/convert.route');
const { getHistory, clearHistory } = require('./routes/history.route');
const { registerWebhook, listWebhooks, getWebhookLogs } = require('./routes/webhook.route');
const { issueSession, generateKey, listKeys } = require('./routes/auth.route');
const { healthCheck } = require('./routes/health.route');
const { optionalOrClientAuth, requireApiKey } = require('./middleware/auth.middleware');
const { isAllowedOrigin } = require('./config/origins');

const app = express();

// Trust Vercel / reverse-proxy X-Forwarded-For headers for accurate rate limiting
app.set('trust proxy', 1);

// -------------------------
// SECURITY MIDDLEWARE
// -------------------------
app.use(
  helmet({
    contentSecurityPolicy: false, // Disabled to allow Monaco Editor CDN if needed in production
  })
);

// CORS: Explicit origin allowlist + same-origin host match; never wildcard with credentials
app.use(
  cors((req, callback) => {
    const origin = req.headers['origin'];
    if (!origin) {
      // Non-browser / server-to-server requests (curl, Postman): no CORS allow-origin header emitted
      return callback(null, { origin: false });
    }

    const allowed = isAllowedOrigin(origin, req.headers['host']);
    return callback(null, {
      origin: allowed,
      methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key', 'X-Gemini-Key'],
      credentials: allowed,
    });
  })
);

// -------------------------
// BODY PARSING & LIMITS
// -------------------------
app.use(express.json({ limit: '250kb' }));
app.use(express.urlencoded({ extended: true, limit: '250kb' }));

// -------------------------
// RATE LIMITING
// -------------------------
const apiRateLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.max,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many requests. Please wait before making additional API calls.',
    code: 'RATE_LIMIT_EXCEEDED',
  },
});

// Stricter rate limit for AI endpoints
const aiRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute window
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'AI request rate limit exceeded. Wait 1 minute and try again.',
    code: 'AI_RATE_LIMIT_EXCEEDED',
  },
});

app.use('/api', apiRateLimiter);

// -------------------------
// API ROUTES
// -------------------------

// Health check (always public)
app.get('/api/health', healthCheck);

// Core AI endpoints (web client + API key auth)
app.post('/api/convert', aiRateLimiter, optionalOrClientAuth, convert);
app.post('/api/explain', aiRateLimiter, optionalOrClientAuth, explain);
app.post('/api/optimize', aiRateLimiter, optionalOrClientAuth, optimize);

// Conversion history (web client + API key auth)
app.get('/api/history', optionalOrClientAuth, getHistory);
app.delete('/api/history', optionalOrClientAuth, clearHistory);

// Webhook management (web client + API key auth)
app.post('/api/webhooks/register', optionalOrClientAuth, registerWebhook);
app.get('/api/webhooks', optionalOrClientAuth, listWebhooks);
app.get('/api/webhooks/logs', optionalOrClientAuth, getWebhookLogs);

// First-party Web UI session issuance (allowlisted browser origins only)
app.get('/api/auth/session', issueSession);

// API Key management (strictly requires an existing valid API key; no web-client header bypass)
app.post('/api/auth/keys', requireApiKey, generateKey);
app.get('/api/auth/keys', requireApiKey, listKeys);

// -------------------------
// 404 HANDLER FOR API
// -------------------------
app.use('/api', (req, res) => {
  res.status(404).json({
    success: false,
    error: `API endpoint not found: ${req.method} ${req.path}`,
    code: 'NOT_FOUND',
  });
});

// -------------------------
// SERVE FRONTEND IN PRODUCTION
// -------------------------
if (process.env.NODE_ENV === 'production') {
  const staticDir = path.resolve(__dirname, '../client/dist');
  app.use(express.static(staticDir));
  app.get('*', (req, res) => {
    res.sendFile(path.join(staticDir, 'index.html'));
  });
}

// -------------------------
// GLOBAL ERROR HANDLER
// -------------------------
app.use((err, req, res, next) => {
  console.error('[GlobalError]', err.message);
  res.status(err.status || 500).json({
    success: false,
    error: err.message || 'An internal server error occurred.',
    code: 'SERVER_ERROR',
  });
});

// -------------------------
// START SERVER (Local Dev)
// -------------------------
// Skip auto-start when this file is loaded as a Vercel serverless function
if (require.main === module) {
  app.listen(config.port, () => {
    console.log(`\n🚀 AI Code Converter Server`);
    console.log(`   Running on:  http://localhost:${config.port}`);
    console.log(`   Environment: ${config.nodeEnv}`);
    console.log(`   Gemini API:  ${config.gemini.apiKey && config.gemini.apiKey !== 'your_gemini_api_key_here' ? '✅ Configured' : '❌ NOT configured (set GEMINI_API_KEY in .env)'}`);
    console.log(`   MongoDB:     ${config.mongodb.uri ? '✅ URI set' : '⚠️  Not configured (using in-memory history)'}`);
    console.log(`   Model:       ${config.gemini.model}\n`);
  });
}

module.exports = app;
