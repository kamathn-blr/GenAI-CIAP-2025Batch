// Demo receiver: verifies the HMAC signature so you can point a webhook at your own deployment.
const { handler, crypto } = require('../../lib/core');
module.exports = handler(['POST'], (req, res) => {
  if (!process.env.WEBHOOK_SECRET)
    return res.status(503).json({ error: 'service_not_configured', message: 'WEBHOOK_SECRET is required to verify webhook signatures.' });
  if (!req.body || typeof req.body !== 'object')
    return res.status(400).json({ error: 'invalid_payload' });
  // Verify the exact bytes sent by the webhook producer when the runtime exposes
  // them. Re-serializing req.body can change whitespace/number formatting.
  const rawBody = req.rawBody ?? req.body;
  const body = Buffer.isBuffer(rawBody) ? rawBody : typeof rawBody === 'string' ? rawBody : JSON.stringify(rawBody);
  const expected = 'sha256=' + crypto.createHmac('sha256', process.env.WEBHOOK_SECRET).update(body).digest('hex');
  const rawSig = Array.isArray(req.headers['x-webhook-signature']) ? req.headers['x-webhook-signature'][0] : req.headers['x-webhook-signature'];
  const got = rawSig || '';
  const gotBuf = Buffer.from(got);
  const expBuf = Buffer.from(expected);
  if (gotBuf.length !== expBuf.length || !crypto.timingSafeEqual(gotBuf, expBuf))
    return res.status(401).json({ error: 'invalid_signature' });
  console.log('Webhook received:', req.body.event, req.body.id);
  res.status(200).json({ received: true, event: req.body.event });
}, { protect: false });
