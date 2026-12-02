const analyze = require('./analyze');
const { sameOrigin, limitIp } = require('./_lib/ui');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  res.setHeader('Cache-Control', 'no-store');
  if (!sameOrigin(req)) return res.status(403).json({ error: 'Forbidden' });
  if (!process.env.UI_CLIENT_KEY) { console.error('UI client key is not configured'); return res.status(500).json({ error: 'UI client is not configured' }); }
  if (!limitIp(req, res)) return;
  // Directly reuse the existing handler, but never pass webhook_url from the browser.
  const forwarded = { ...req, method: 'POST', body: { input: req.body?.input, type: req.body?.type }, headers: { ...req.headers, 'x-api-key': process.env.UI_CLIENT_KEY } };
  return analyze(forwarded, res);
};
