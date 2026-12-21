import {
  webhookEstimateCompletedSchema,
  webhookRegisterSchema,
  webhookTestSchema,
} from '../utils/validators.js';
import {
  deleteWebhook,
  deliverWebhook,
  dispatchWebhookEvent,
  getWebhookById,
  getWebhookLogs,
  listWebhooks,
  registerWebhook,
} from '../services/webhookService.js';
import { AppError } from '../utils/errors.js';

export function registerWebhookHandler(req, res, next) {
  try {
    const input = webhookRegisterSchema.parse(req.body);
    const created = registerWebhook(input);
    return res.status(201).json({
      success: true,
      data: created,
    });
  } catch (err) {
    return next(err);
  }
}

export function listWebhooksHandler(_req, res, next) {
  try {
    const webhooks = listWebhooks();
    return res.status(200).json({
      success: true,
      count: webhooks.length,
      data: webhooks,
    });
  } catch (err) {
    return next(err);
  }
}

export function deleteWebhookHandler(req, res, next) {
  try {
    const removed = deleteWebhook(req.params.id);
    if (!removed) {
      throw new AppError(404, 'WEBHOOK_NOT_FOUND', `Webhook "${req.params.id}" not found.`);
    }
    return res.status(200).json({
      success: true,
      message: 'Webhook deleted successfully',
    });
  } catch (err) {
    return next(err);
  }
}

export function getWebhookLogsHandler(req, res, next) {
  try {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const logs = getWebhookLogs(limit);
    return res.status(200).json({
      success: true,
      count: logs.length,
      data: logs,
    });
  } catch (err) {
    return next(err);
  }
}

export async function testWebhookHandler(req, res, next) {
  try {
    const { webhookId, url } = webhookTestSchema.parse(req.body || {});
    let targetWebhook;

    if (webhookId) {
      targetWebhook = getWebhookById(webhookId);
      if (!targetWebhook) {
        throw new AppError(404, 'WEBHOOK_NOT_FOUND', `Webhook "${webhookId}" not found.`);
      }
    } else if (url) {
      targetWebhook = { id: null, url, secret: '' };
    } else {
      const existing = listWebhooks();
      if (existing.length === 0) {
        throw new AppError(
          400,
          'NO_WEBHOOK_TARGET',
          'Provide a webhookId or url, or register a webhook first.'
        );
      }
      targetWebhook = getWebhookById(existing[0].id);
    }

    const samplePayload = {
      event: 'estimate.completed',
      projectName: 'Smart Home Automation (Webhook Test)',
      estimatedCost: 8500,
      currency: 'INR',
      status: 'completed',
      test: true,
      timestamp: new Date().toISOString(),
    };

    const result = await deliverWebhook({
      webhook: targetWebhook,
      event: 'estimate.completed',
      payload: samplePayload,
    });

    const statusCode = result.status === 'delivered' ? 200 : 502;
    return res.status(statusCode).json({
      success: result.status === 'delivered',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

export async function estimateCompletedWebhookHandler(req, res, next) {
  try {
    const payload = webhookEstimateCompletedSchema.parse(req.body);
    const eventPayload = {
      event: 'estimate.completed',
      estimateId: payload.estimateId || null,
      projectName: payload.projectName,
      estimatedCost: payload.estimatedCost,
      currency: payload.currency,
      status: payload.status,
      timestamp: new Date().toISOString(),
    };

    const deliveries = await dispatchWebhookEvent('estimate.completed', eventPayload);
    return res.status(200).json({
      success: true,
      data: {
        event: 'estimate.completed',
        dispatchedCount: deliveries.length,
        deliveries,
      },
    });
  } catch (err) {
    return next(err);
  }
}
