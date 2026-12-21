const os = require('os');
const geminiService = require('../services/gemini.service');
const historyService = require('../services/history.service');

const startTime = Date.now();

/**
 * GET /api/health
 * Returns comprehensive health status of the application
 */
async function healthCheck(req, res) {
  const dbStatus = await historyService.getAsyncStatus();

  const health = {
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: `${Math.floor((Date.now() - startTime) / 1000)}s`,
    version: '1.0.0',
    services: {
      gemini: {
        configured: geminiService.isConfigured(),
        model: geminiService.modelName,
        status: geminiService.isConfigured() ? 'ready' : 'not_configured',
      },
      database: {
        connected: dbStatus.connected,
        storageType: dbStatus.storageType,
        historyItemCount: dbStatus.itemCount,
        status: dbStatus.connected ? 'connected' : 'in-memory-fallback',
      },
      server: {
        nodeVersion: process.version,
        platform: process.platform,
        arch: process.arch,
        memoryUsageMB: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
        totalMemoryMB: Math.round(os.totalmem() / 1024 / 1024),
      },
    },
  };

  if (!geminiService.isConfigured()) {
    health.status = 'degraded';
    health.warnings = ['Gemini API key is not configured. AI features are unavailable.'];
  }

  const statusCode = health.status === 'healthy' ? 200 : (health.status === 'degraded' ? 200 : 503);
  return res.status(statusCode).json({ success: true, health });
}

module.exports = { healthCheck };
