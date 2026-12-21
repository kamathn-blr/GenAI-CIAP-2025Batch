// POST /api/v1/webhooks/test - send a sample webhook to your address.
import { ApiError, endpoint, json, readJson } from '../../../lib/http.js';
import { requireApiKey } from '../../../lib/auth.js';
import { checkWebhookUrl, sendWebhook } from '../../../lib/webhook.js';

export default endpoint('POST', async (request) => {
  requireApiKey(request, 'webhook');
  const body = await readJson(request);
  if (!body.webhook_url) throw new ApiError(400, 'invalid_webhook_url', '"webhook_url" is required.');
  const url = await checkWebhookUrl(body.webhook_url);
  const webhook = await sendWebhook(url, 'webhook.test', { message: 'Test webhook from Logic to Flowchart Generator' });
  return json(webhook.delivered ? 200 : 502, { success: webhook.delivered, webhook });
});
