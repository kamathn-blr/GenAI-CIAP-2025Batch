const { authenticate } = require('./_lib/auth');

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const client = authenticate(req, res, { rateLimit: false });
  if (!client) return;
  return res.status(200).json({ client: client.name, limit_per_minute: client.limit });
};
