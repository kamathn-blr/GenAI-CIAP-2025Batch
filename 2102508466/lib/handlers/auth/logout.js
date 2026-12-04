const { handler, parseCookies, supabase } = require('../../core');

module.exports = handler(['POST'], async (req, res) => {
  const cookie = parseCookies(req).session;
  const session = cookie && supabase.parseSessionCookie(cookie);
  try { if (session?.access_token) await supabase.logout(session.access_token); }
  finally { supabase.clearSessionCookie(res); }
  return res.status(200).json({ ok: true });
}, { protect: false });
