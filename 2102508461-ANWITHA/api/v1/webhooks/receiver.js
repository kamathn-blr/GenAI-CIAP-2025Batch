// POST /api/v1/webhooks/receiver - example receiver that verifies the signature.
import { ApiError, endpoint, json, readText } from '../../../lib/http.js';
import { verifySignature } from '../../../lib/webhook.js';

export default endpoint('POST', async (request) => {
  const secret = process.env.WEBHOOK_SECRET;
  if (!secret) throw new ApiError(503, 'server_not_configured', 'WEBHOOK_SECRET is not set on the server.');

  const body = await readText(request);
  const valid = verifySignature(
    request.headers.get('x-webhook-timestamp'),
    body,
    request.headers.get('x-webhook-signature'),
    secret,
  );
  if (!valid) throw new ApiError(401, 'invalid_signature', 'The webhook signature is not valid.');

  const payload = JSON.parse(body);
  console.log('Webhook received:', payload.event, payload.id);
  return json(200, { success: true, received: payload.event });
});
