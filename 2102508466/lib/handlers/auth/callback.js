const { handler, supabase } = require('../../core');

function isSameOriginRequest(req) {
  const rawOrigin = Array.isArray(req.headers.origin) ? req.headers.origin[0] : req.headers.origin;
  const rawHost = req.headers['x-forwarded-host'] || req.headers.host;
  if (typeof rawOrigin !== 'string' || typeof rawHost !== 'string') return false;
  try {
    const origin = new URL(rawOrigin);
    const host = String(rawHost).split(',')[0].trim().toLowerCase();
    const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
    const expectedProtocol = forwardedProto ? `${forwardedProto.replace(/:$/, '')}:` : (host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http:' : 'https:');
    return origin.host.toLowerCase() === host && origin.protocol === expectedProtocol;
  } catch { return false; }
}

module.exports = handler(['POST'], async (req, res) => {
  if (!isSameOriginRequest(req)) return res.status(403).json({ error: 'invalid_origin', message: 'This confirmation request must come from NutriMate AI.' });
  const { access_token, refresh_token, type, expires_in } = req.body || {};
  if (typeof access_token !== 'string' || access_token.length < 20 || access_token.length > 8192 ||
      typeof refresh_token !== 'string' || refresh_token.length < 20 || refresh_token.length > 8192 ||
      !['signup', 'email', 'recovery'].includes(type)) {
    return res.status(400).json({ error: 'invalid_confirmation', message: 'The email confirmation link is incomplete or unsupported. Request a new confirmation email.' });
  }

  let session;
  let user;
  try {
    // Exchange the link's token pair through GoTrue so the refresh token is
    // verified and rotated before it is placed in our HttpOnly cookie.
    session = await supabase.refreshSession(refresh_token);
    user = await supabase.getUser(session.access_token);
  }
  catch (error) {
    if ([400, 401, 403].includes(error.status)) return res.status(400).json({ error: 'invalid_confirmation', message: 'This confirmation link is invalid or expired. Request a new confirmation email.' });
    throw error;
  }
  if (!user?.id || !supabase.isEmailVerified(user)) {
    return res.status(403).json({ error: 'email_not_verified', message: 'Supabase has not confirmed this email address yet. Open the latest confirmation email and try again.' });
  }

  const lifetime = Number.isInteger(Number(session.expires_in)) && Number(session.expires_in) >= 60 && Number(session.expires_in) <= 86400
    ? Number(session.expires_in)
    : Number.isInteger(Number(expires_in)) && Number(expires_in) >= 60 && Number(expires_in) <= 86400 ? Number(expires_in) : 3600;
  supabase.setSessionCookie(res, { ...session, expires_in: lifetime, expires_at: Math.floor(Date.now() / 1000) + lifetime });
  const message = type === 'recovery' ? 'Password reset link verified. Choose a new password to continue.' : 'Email confirmed. Your account is ready.';
  return res.status(200).json({ ok: true, user: supabase.publicUser(user), type, message });
}, { protect: false });
