const webhookService = require('../services/webhook.service');

/**
 * POST /api/webhooks/register
 * Register a new webhook endpoint URL
 */
async function registerWebhook(req, res) {
  try {
    const { url, secret, eventTypes } = req.body;

    if (!url) {
      return res.status(400).json({
        success: false,
        error: 'Webhook URL is required.',
        code: 'MISSING_URL',
      });
    }

    const webhook = await webhookService.registerWebhook({ url, secret, eventTypes });

    return res.status(201).json({
      success: true,
      message: 'Webhook registered successfully.',
      webhook,
    });
  } catch (error) {
    const statusCode = error.statusCode || 400;
    return res.status(statusCode).json({
      success: false,
      error: error.message,
    });
  }
}

/**
 * GET /api/webhooks
 * List registered webhooks
 */
async function listWebhooks(req, res) {
  const webhooks = await webhookService.listWebhooks();
  return res.status(200).json({ success: true, count: webhooks.length, webhooks });
}

/**
 * GET /api/webhooks/logs
 * Get recent webhook delivery logs
 */
async function getWebhookLogs(req, res) {
  const logs = await webhookService.getRecentLogs();
  return res.status(200).json({ success: true, count: logs.length, logs });
}

module.exports = { registerWebhook, listWebhooks, getWebhookLogs };
