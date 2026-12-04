import crypto from 'crypto';
import { db } from '../config/db.js';
import { config } from '../config/env.js';
import * as aiService from '../services/aiService.js';
import { testWebhook } from '../services/webhookService.js';

export function getV1Root(req, res) {
  res.json({
    service: 'BrainSync Student Platform REST API v1',
    version: '1.0.0',
    documentation: '/api-docs',
    endpoints: {
      ai_tutor: 'POST /api/v1/ai/tutor',
      keys: 'GET /api/v1/keys, POST /api/v1/keys, DELETE /api/v1/keys/:id',
      webhooks: 'GET /api/v1/webhooks, POST /api/v1/webhooks, DELETE /api/v1/webhooks/:id',
      export_groups: 'GET /api/v1/export/groups',
      export_resources: 'GET /api/v1/export/resources',
    },
  });
}

// AI Study Assistant
export async function handleAiTutor(req, res, next) {
  try {
    const { prompt, subject, topic } = req.body;
    if (!prompt || !prompt.trim()) {
      return res.status(400).json({ success: false, error: 'Student prompt is required.' });
    }

    const result = await aiService.askAiTutor({ prompt, subject, topic });
    const statusCode = result.success ? 200 : result.configured === false ? 503 : 500;
    res.status(statusCode).json(result);
  } catch (err) {
    next(err);
  }
}

// Data Export Endpoints
export async function exportGroups(req, res, next) {
  try {
    const userId = req.apiKey?.user_id || req.user?.id;
    const allGroups = await db.collection('groups').find();
    const allMemberships = await db.collection('group_members').find();
    const userMemberships = userId ? allMemberships.filter((membership) => membership.user_id === userId) : [];
    const memberGroupIds = new Set(userMemberships.map((membership) => membership.group_id));
    const groups = allGroups.filter((group) => !group.is_private || memberGroupIds.has(group.id));

    const exported = groups.map((g) => ({
      id: g.id,
      name: g.name,
      subject: g.subject,
      description: g.description,
      is_private: g.is_private,
      member_count: allMemberships.filter((membership) => membership.group_id === g.id).length,
      created_at: g.created_at,
    }));

    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10);
    const paginated = limit ? exported.slice((page - 1) * limit, page * limit) : exported;

    res.json({
      success: true,
      count: paginated.length,
      pagination: limit ? { page, limit, total: exported.length, pages: Math.ceil(exported.length / limit) } : undefined,
      exported_at: new Date().toISOString(),
      data: paginated,
    });
  } catch (err) {
    next(err);
  }
}

export async function exportResources(req, res, next) {
  try {
    const userId = req.apiKey?.user_id || req.user?.id;
    const allResources = await db.collection('resources').find();
    const memberships = userId ? await db.collection('group_members').find({ user_id: userId }) : [];
    const memberGroupIds = new Set(memberships.map((membership) => membership.group_id));
    const resources = allResources.filter((resource) => !resource.group_id || memberGroupIds.has(resource.group_id));
    const exported = resources.map((r) => ({
      id: r.id,
      title: r.title,
      subject: r.subject,
      semester: r.semester,
      resource_type: r.resource_type,
      file_name: r.file_name,
      download_count: r.download_count,
      upvotes_count: r.upvotes_count,
      created_at: r.created_at,
    }));

    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10);
    const paginated = limit ? exported.slice((page - 1) * limit, page * limit) : exported;

    res.json({
      success: true,
      count: paginated.length,
      pagination: limit ? { page, limit, total: exported.length, pages: Math.ceil(exported.length / limit) } : undefined,
      exported_at: new Date().toISOString(),
      data: paginated,
    });
  } catch (err) {
    next(err);
  }
}

// API Keys Management
export async function listKeys(req, res, next) {
  try {
    const keys = await db.collection('api_keys').find({ user_id: req.user.id });
    const safe = keys.map(({ key_hash, ...rest }) => rest);
    res.json({ success: true, count: safe.length, keys: safe });
  } catch (err) {
    next(err);
  }
}

export async function createKey(req, res, next) {
  try {
    const { name, scopes, expires_in_days } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, error: 'Key name is required.' });
    }

    const rawToken = `bs_live_${crypto.randomBytes(24).toString('hex')}`;
    const keyPrefix = rawToken.substring(0, 14);
    const keyHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    let expiresAt = null;
    if (expires_in_days && Number(expires_in_days) > 0) {
      expiresAt = new Date(Date.now() + Number(expires_in_days) * 86400000).toISOString();
    }

    const record = await db.collection('api_keys').create({
      user_id: req.user.id,
      name: name.trim(),
      key_hash: keyHash,
      key_prefix: keyPrefix,
      scopes: scopes || ['read', 'write'],
      is_active: true,
      last_used_at: null,
      expires_at: expiresAt,
    });

    res.status(201).json({
      success: true,
      message: 'API Key generated. Copy it now, it will never be displayed again.',
      api_key: rawToken,
      rawKey: rawToken,
      apiKey: {
        id: record.id,
        name: record.name,
        key: rawToken,
        key_prefix: record.key_prefix,
        scopes: record.scopes,
        expires_at: record.expires_at,
        created_at: record.created_at,
      },
      key_info: {
        id: record.id,
        name: record.name,
        key_prefix: record.key_prefix,
        scopes: record.scopes,
        expires_at: record.expires_at,
        created_at: record.created_at,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function revokeKey(req, res, next) {
  try {
    const { id } = req.params;
    const key = await db.collection('api_keys').findById(id);
    if (!key || key.user_id !== req.user.id) {
      return res.status(404).json({ success: false, error: 'API key not found.' });
    }

    await db.collection('api_keys').update(id, { is_active: false });
    res.json({ success: true, message: 'API key revoked successfully.' });
  } catch (err) {
    next(err);
  }
}

// Webhooks
export async function listWebhooks(req, res, next) {
  try {
    const webhooks = await db.collection('webhooks').find({ user_id: req.user.id });
    const deliveries = await db.collection('webhook_deliveries').find();

    const enriched = webhooks.map((webhook) => {
      const { secret, ...safeWebhook } = webhook;
      return {
        ...safeWebhook,
        delivery_count: deliveries.filter((delivery) => delivery.webhook_id === webhook.id).length,
      };
    });

    res.json({ success: true, count: enriched.length, webhooks: enriched });
  } catch (err) {
    next(err);
  }
}

export async function createWebhook(req, res, next) {
  try {
    const { url, events } = req.body;
    let parsedUrl;
    try {
      parsedUrl = new URL(url);
    } catch {
      return res.status(400).json({ success: false, error: 'A valid HTTP/HTTPS webhook URL is required.' });
    }
    const hostname = parsedUrl.hostname.toLowerCase();
    const blockedHost = config.nodeEnv === 'production' && (
      hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local') ||
      hostname === '127.0.0.1' || hostname === '::1' || /^10\./.test(hostname) || /^192\.168\./.test(hostname) ||
      /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(hostname) || hostname === '0.0.0.0'
    );
    if (!['http:', 'https:'].includes(parsedUrl.protocol) || parsedUrl.username || parsedUrl.password || blockedHost) {
      return res.status(400).json({ success: false, error: 'Webhook URL must use HTTP/HTTPS and a publicly reachable host.' });
    }

    const secret = `whsec_${crypto.randomBytes(24).toString('hex')}`;
    const newWebhook = await db.collection('webhooks').create({
      user_id: req.user.id,
      url: url.trim(),
      secret,
      events: events && events.length > 0 ? events : ['*'],
      is_active: true,
    });

    res.status(201).json({
      success: true,
      message: 'Webhook subscription registered.',
      webhook: newWebhook,
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteWebhook(req, res, next) {
  try {
    const { id } = req.params;
    const webhook = await db.collection('webhooks').findById(id);
    if (!webhook || webhook.user_id !== req.user.id) {
      return res.status(404).json({ success: false, error: 'Webhook not found.' });
    }

    await db.collection('webhooks').delete(id);
    res.json({ success: true, message: 'Webhook deleted successfully.' });
  } catch (err) {
    next(err);
  }
}

export async function testWebhookDelivery(req, res, next) {
  try {
    const { id } = req.params;
    const webhook = await db.collection('webhooks').findById(id);
    if (!webhook || webhook.user_id !== req.user.id) {
      return res.status(404).json({ success: false, error: 'Webhook not found.' });
    }

    const delivery = await testWebhook(id);
    res.status(200).json({
      success: true,
      message: 'Test ping dispatched.',
      delivery,
    });
  } catch (err) {
    next(err);
  }
}

export async function getWebhookDeliveries(req, res, next) {
  try {
    const { id } = req.params;
    const webhook = await db.collection('webhooks').findById(id);
    if (!webhook || webhook.user_id !== req.user.id) {
      return res.status(404).json({ success: false, error: 'Webhook not found.' });
    }

    const allDeliveries = await db.collection('webhook_deliveries').find({ webhook_id: id });
    allDeliveries.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    res.json({
      success: true,
      count: allDeliveries.length,
      deliveries: allDeliveries.slice(0, 50),
    });
  } catch (err) {
    next(err);
  }
}
