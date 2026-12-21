import crypto from 'crypto';
import { db } from '../config/db.js';
import { testWebhook } from '../services/webhookService.js';

export const createWebhook = (req, res) => {
  const { url, description, events, secret } = req.body;

  if (!url || !url.startsWith('http')) {
    return res.status(400).json({
      success: false,
      error: 'A valid HTTP or HTTPS webhook destination URL is required.',
    });
  }

  const allowedEvents = [
    'resource.created',
    'discussion.created',
    'session.scheduled',
    'member.joined',
    '*',
  ];

  const selectedEvents = Array.isArray(events) && events.length > 0
    ? events.filter((e) => allowedEvents.includes(e))
    : ['resource.created', 'discussion.created', 'session.scheduled'];

  const generatedSecret = secret || `whsec_${crypto.randomBytes(24).toString('hex')}`;

  const newWebhook = db.table('webhooks').insert({
    user_id: req.user.id,
    url,
    description: description || 'BrainSync Webhook Endpoint',
    secret: generatedSecret,
    events: selectedEvents,
    is_active: true,
  });

  res.status(201).json({
    success: true,
    message: 'Webhook endpoint registered successfully.',
    webhook: newWebhook,
  });
};

export const getWebhooks = (req, res) => {
  const webhooks = db.table('webhooks').find(
    (w) => w.user_id === req.user.id || req.user.role === 'admin'
  );

  const enriched = webhooks.map((w) => {
    const deliveryCount = db.table('webhook_deliveries').count((d) => d.webhook_id === w.id);
    const lastDelivery = db.table('webhook_deliveries').find((d) => d.webhook_id === w.id);
    lastDelivery.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    return {
      id: w.id,
      url: w.url,
      description: w.description,
      events: w.events,
      secret: w.secret,
      is_active: w.is_active,
      created_at: w.created_at,
      totalDeliveries: deliveryCount,
      lastDeliveryStatus: lastDelivery[0]?.response_status || null,
      lastDeliverySuccess: lastDelivery[0]?.success ?? null,
    };
  });

  res.status(200).json({
    success: true,
    webhooks: enriched,
  });
};

export const getWebhookById = (req, res) => {
  const webhook = db.table('webhooks').findById(req.params.id);
  if (!webhook) {
    return res.status(404).json({ success: false, error: 'Webhook not found.' });
  }

  if (webhook.user_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ success: false, error: 'Access denied.' });
  }

  res.status(200).json({
    success: true,
    webhook,
  });
};

export const updateWebhook = (req, res) => {
  const { id } = req.params;
  const webhook = db.table('webhooks').findById(id);

  if (!webhook) {
    return res.status(404).json({ success: false, error: 'Webhook not found.' });
  }

  if (webhook.user_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ success: false, error: 'Access denied.' });
  }

  const { url, description, events, is_active } = req.body;
  const updated = db.table('webhooks').update(id, {
    ...(url && { url }),
    ...(description !== undefined && { description }),
    ...(events && { events }),
    ...(is_active !== undefined && { is_active: Boolean(is_active) }),
  });

  res.status(200).json({
    success: true,
    message: 'Webhook updated successfully.',
    webhook: updated,
  });
};

export const deleteWebhook = (req, res) => {
  const { id } = req.params;
  const webhook = db.table('webhooks').findById(id);

  if (!webhook) {
    return res.status(404).json({ success: false, error: 'Webhook not found.' });
  }

  if (webhook.user_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ success: false, error: 'Access denied.' });
  }

  db.table('webhooks').delete(id);
  db.table('webhook_deliveries').deleteWhere((d) => d.webhook_id === id);

  res.status(200).json({
    success: true,
    message: 'Webhook deleted successfully.',
  });
};

export const testWebhookDelivery = async (req, res) => {
  const { id } = req.params;
  const webhook = db.table('webhooks').findById(id);

  if (!webhook) {
    return res.status(404).json({ success: false, error: 'Webhook not found.' });
  }

  if (webhook.user_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ success: false, error: 'Access denied.' });
  }

  try {
    const delivery = await testWebhook(id);
    res.status(200).json({
      success: true,
      message: 'Test ping dispatched.',
      delivery,
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: `Webhook delivery test failed: ${err.message}`,
    });
  }
};

export const getWebhookDeliveries = (req, res) => {
  const { id } = req.params;
  const webhook = db.table('webhooks').findById(id);

  if (!webhook) {
    return res.status(404).json({ success: false, error: 'Webhook not found.' });
  }

  if (webhook.user_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ success: false, error: 'Access denied.' });
  }

  const deliveries = db.table('webhook_deliveries').find((d) => d.webhook_id === id);
  deliveries.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  res.status(200).json({
    success: true,
    deliveries: deliveries.slice(0, 50),
  });
};

export default {
  createWebhook,
  getWebhooks,
  getWebhookById,
  updateWebhook,
  deleteWebhook,
  testWebhookDelivery,
  getWebhookDeliveries,
};
