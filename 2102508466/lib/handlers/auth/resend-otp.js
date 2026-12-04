const { handler, storage, supabase } = require('../../core');
const authRedirect = require('../../auth-redirect');

module.exports = handler(['POST'], async (req, res) => {
  const { email } = req.body || {};
  if (typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'validation_error', message: 'Valid email is required.' });
  const normalizedEmail = email.trim().toLowerCase();
  const limit = await storage.checkRateLimit(`confirmation-email:${normalizedEmail}`, 3, 3600);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(Math.max(1, Math.ceil(limit.reset - Date.now() / 1000))));
    return res.status(429).json({ error: 'email_rate_limited', message: 'Too many confirmation email requests. Please wait before requesting another email.' });
  }
  try { await supabase.resendOtp(normalizedEmail, 'signup', authRedirect(req)); }
  catch (error) {
    if (error.status === 429) return res.status(429).json({ error: 'email_rate_limited', message: 'Supabase temporarily limited confirmation emails. Please wait before requesting another email.' });
    throw error;
  }
  return res.status(200).json({ ok: true, message: 'If the account is pending verification, Supabase Auth sent a new 6-digit verification code.' });
}, { protect: false });
