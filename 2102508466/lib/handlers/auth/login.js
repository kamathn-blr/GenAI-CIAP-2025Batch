const { handler, storage, supabase } = require('../../core');

module.exports = handler(['POST'], async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string' || email.length > 254 || password.length > 128) return res.status(400).json({ error: 'validation_error', message: 'Valid email and password are required.' });
  const normalizedEmail = email.trim().toLowerCase();
  const limit = await storage.checkRateLimit(`login:${normalizedEmail}`, 10, 900);
  if (!limit.allowed) return res.status(429).json({ error: 'login_rate_limited', message: 'Too many sign-in attempts. Wait a few minutes before trying again. No confirmation email was sent.' });
  let session;
  try { session = await supabase.passwordLogin(normalizedEmail, password); }
  catch (error) {
    if (error.status === 429) return res.status(429).json({ error: 'login_rate_limited', message: 'Supabase temporarily limited sign-in attempts. Wait a few minutes before trying again. Password login does not send confirmation emails.' });
    if (error.status === 403 || /email not confirmed|email_not_confirmed/i.test(error.message)) return res.status(403).json({ error: 'email_not_verified', message: 'Verify your email before signing in. Open the confirmation link in your inbox or choose “Resend confirmation email”.' });
    if (error.status === 400 || error.status === 401) return res.status(401).json({ error: 'invalid_credentials', message: 'Invalid email or password.' });
    throw error;
  }
  if (!session.access_token || !session.user?.id || !supabase.isEmailVerified(session.user)) return res.status(403).json({ error: 'email_not_verified', message: 'Verify your email before signing in. Open the confirmation link in your inbox or choose “Resend confirmation email”.' });
  supabase.setSessionCookie(res, session);
  return res.status(200).json({ user: supabase.publicUser(session.user), message: 'Signed in.' });
}, { protect: false });
