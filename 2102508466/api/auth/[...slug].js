const handlers = {
  callback: require('../../lib/handlers/auth/callback'),
  'forgot-password': require('../../lib/handlers/auth/forgot-password'),
  login: require('../../lib/handlers/auth/login'),
  logout: require('../../lib/handlers/auth/logout'),
  me: require('../../lib/handlers/auth/me'),
  password: require('../../lib/handlers/auth/password'),
  'resend-otp': require('../../lib/handlers/auth/resend-otp'),
  'reset-password': require('../../lib/handlers/auth/reset-password'),
  signup: require('../../lib/handlers/auth/signup'),
  'verify-otp': require('../../lib/handlers/auth/verify-otp'),
};

module.exports = async (req, res) => {
  const slug = Array.isArray(req.query?.slug)
    ? req.query.slug[0]
    : (req.query?.slug || String(req.url || '').split('?')[0].replace(/^\/api\/auth\/?/, '').split('/')[0]);
  const handler = handlers[slug];
  if (!handler) {
    return res.status(404).json({ error: 'not_found', message: 'Auth endpoint not found.' });
  }
  return handler(req, res);
};
