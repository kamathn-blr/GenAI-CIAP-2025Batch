const { handler, storage } = require('../lib/core');
module.exports = handler(['GET'], async (req, res) => {
  const production = process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production';
  let database = storage.isConfigured() ? 'unknown' : 'not_configured';
  if (storage.isConfigured()) {
    try { await storage.ping(); database = 'ok'; }
    catch { database = 'error'; }
  }
  const authConfigured = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY);
  const ready = !production || (database === 'ok' && authConfigured);
  const missingConfiguration = [
    !process.env.SUPABASE_URL && 'SUPABASE_URL',
    !process.env.SUPABASE_ANON_KEY && 'SUPABASE_ANON_KEY',
    !process.env.SUPABASE_SERVICE_ROLE_KEY && 'SUPABASE_SERVICE_ROLE_KEY'
  ].filter(Boolean);
  return res.status(ready ? 200 : 503).json({
    status: ready ? 'ok' : 'degraded', service: 'nutrimate-ai', database,
    supabase_auth_configured: authConfigured,
    missing_configuration: missingConfiguration,
    gemini_configured: Boolean(process.env.GEMINI_API_KEY),
    time: new Date().toISOString()
  });
}, { protect: false });
