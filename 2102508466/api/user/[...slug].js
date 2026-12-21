const handlers = {
  profile: require('../../lib/handlers/user/profile'),
  'saved-plans': require('../../lib/handlers/user/saved-plans'),
};

module.exports = async (req, res) => {
  const slug = Array.isArray(req.query?.slug)
    ? req.query.slug[0]
    : (req.query?.slug || String(req.url || '').split('?')[0].replace(/^\/api\/user\/?/, '').split('/')[0]);
  const handler = handlers[slug];
  if (!handler) {
    return res.status(404).json({ error: 'not_found', message: 'User endpoint not found.' });
  }
  return handler(req, res);
};
