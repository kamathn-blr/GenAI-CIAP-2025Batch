const { handler, storage, supabase } = require('../../core');
const authRedirect = require('../../auth-redirect');

module.exports = handler(['POST'], async (req, res) => {
  const { email, password, name } = req.body || {};
  if (typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'validation_error', message: 'Valid email address is required.' });
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) return res.status(400).json({ error: 'validation_error', message: 'Password must be between 8 and 128 characters.' });
  const ip = String(req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || 'signup').split(',')[0].trim();
  let limit = { allowed: true };
  try {
    limit = await storage.checkRateLimit(`signup:${ip}`, 10, 3600);
  } catch (rateLimitError) {
    console.warn('[signup] rate limit check failed:', rateLimitError.message);
  }
  if (!limit.allowed) return res.status(429).json({ error: 'rate_limit_exceeded', message: 'Too many signup attempts. Try again later.' });

  let result;
  try {
    result = await supabase.signup(email.trim().toLowerCase(), password, typeof name === 'string' ? name.trim().slice(0, 100) : '', authRedirect(req));
  } catch (error) {
    const code = String(error.code || '').toLowerCase();
    const message = String(error.message || '').toLowerCase();
    if ([400, 409].includes(error.status) && (/user_already_exists|email_exists|user_exists/.test(code) || /already (registered|exists)/.test(message))) {
      return res.status(409).json({ error: 'account_exists', message: 'An account already exists for this email. Sign in instead. If it is unverified, request a new verification code.' });
    }
    if (error.status === 429) {
      const retry = Number(error.retryAfter);
      if (Number.isFinite(retry) && retry > 0) res.setHeader('Retry-After', String(Math.min(86400, Math.ceil(retry))));
      return res.status(429).json({ error: 'email_rate_limited', message: 'Supabase temporarily limited signup emails. Please wait before trying again; repeated requests will not help.' });
    }
    if ([400, 403].includes(error.status)) {
      return res.status(400).json({ error: code || 'signup_failed', message: error.message || 'Could not create account with those details.' });
    }
    return res.status(502).json({ error: 'auth_service_error', message: error.message || 'Authentication service could not complete signup. Check Supabase Auth and SMTP settings.' });
  }
  const user = result.user;
  if (!user) return res.status(502).json({ error: 'auth_error', message: 'Supabase Auth returned no user record. Confirm that email signups are enabled. With email confirmation enabled, signup returns an unverified user and no session until the confirmation link is opened.' });
  const confirmed = supabase.isEmailVerified(user);
  if (confirmed && result.access_token) {
    supabase.setSessionCookie(res, result);
    return res.status(201).json({ user: supabase.publicUser(user), message: 'Account created and email verified.' });
  }
  return res.status(201).json({ pending_verification: true, email: user.email || email.trim().toLowerCase(), message: 'Account created. Enter the 6-digit verification code sent to your email.' });
}, { protect: false });
