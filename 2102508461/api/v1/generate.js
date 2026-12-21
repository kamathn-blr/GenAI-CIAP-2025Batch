// POST /api/v1/generate - for other applications. An API key is required.
import { endpoint, json, readJson } from '../../lib/http.js';
import { requireApiKey } from '../../lib/auth.js';
import { createFlowchart } from '../../lib/generate.js';
import { checkWebhookUrl } from '../../lib/webhook.js';

export default endpoint('POST', async (request) => {
  const client = requireApiKey(request, 'generate');
  const body = await readJson(request);

  // A webhook chosen by the caller needs the "webhook" permission.
  let webhookUrl = process.env.WEBHOOK_URL || '';
  if (body.webhook_url) {
    requireApiKey(request, 'webhook');
    webhookUrl = await checkWebhookUrl(body.webhook_url);
  }

  return json(200, await createFlowchart(body.logic, client.name, webhookUrl, body.output));
});
