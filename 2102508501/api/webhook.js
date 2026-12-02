const { verifySignature } = require('./_lib/webhook');
const { authenticate } = require('./_lib/auth');

function sendJson(res, status, body) { res.status(status).json(body); }
async function readBody(req) {
  if (Buffer.isBuffer(req.body)) return req.body.toString();
  if (typeof req.body === 'string') return req.body;
  if (req.body === undefined) {
    return new Promise((resolve, reject) => {
      const chunks = [];
      req.on('data', (chunk) => chunks.push(chunk));
      req.on('end', () => resolve(Buffer.concat(chunks).toString()));
      req.on('error', reject);
    });
  }
  // Vercel's default parser provides an object; stringify it for compatibility.
  return JSON.stringify(req.body || {});
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Method not allowed' });
  const client = authenticate(req, res); if (!client) return;
  const rawBody = await readBody(req);
  let body;
  try { body = typeof req.body === 'object' && !Buffer.isBuffer(req.body) ? req.body : JSON.parse(rawBody); }
  catch (_) { return sendJson(res, 400, { error: 'Invalid JSON' }); }
  const { event, data, id } = body || {};
  if (typeof event !== 'string' || !event.trim() || !data || typeof data !== 'object' || Array.isArray(data)) {
    return sendJson(res, 400, { error: 'event must be a string and data must be an object' });
  }
  const signature = req.headers['x-phishguard-signature'];
  if (signature) {
    if (!verifySignature(signature, rawBody)) return sendJson(res, 401, { error: 'Invalid webhook signature' });
    console.log('Verified inbound webhook:', { client: client.name, event, id });
    return sendJson(res, 200, { received: true, verified: true, event, id });
  }
  console.log('Inbound webhook received:', { client: client.name, event, data });
  return sendJson(res, 200, { received: true, event });
};

// Keep the original bytes so signed requests can be verified exactly.
module.exports.config = { api: { bodyParser: false } };
