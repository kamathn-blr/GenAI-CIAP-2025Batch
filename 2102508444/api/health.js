const { handleCorsPreflight, sendJson, sendError } = require('../lib/util');

module.exports = async function handler(req, res) {
  if (handleCorsPreflight(req, res)) return;

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET, OPTIONS');
    return sendError(res, 405, `Method ${req.method} Not Allowed`);
  }

  return sendJson(res, 200, {
    status: 'ok',
    service: 'CodeGenerator',
    time: new Date().toISOString(),
  });
};
