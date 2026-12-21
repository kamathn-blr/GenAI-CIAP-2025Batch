const { handler, supabase } = require('../../core');

module.exports = handler(['POST'], async (req, res) => {
  const { email, otp, token, type = 'signup' } = req.body || {};
  const code = typeof otp === 'string' ? otp : token;
  if (typeof email !== 'string' || email.length > 254 || typeof code !== 'string' || !/^\d{6,10}$/.test(code) || !['signup','email'].includes(type)) return res.status(400).json({ error: 'validation_error', message: 'Enter a valid email and the 6-digit verification code from your email.' });
  let session;
  try { session = await supabase.verifyOtp(email.trim().toLowerCase(), code, type); }
  catch (error) {
    if ([400, 401, 403].includes(error.status)) return res.status(400).json({ error: 'invalid_otp', message: 'That verification code is incorrect or expired. Request a new code and try again.' });
    throw error;
  }
  if (!session.access_token || !supabase.isEmailVerified(session.user)) return res.status(400).json({ error: 'verification_incomplete', message: 'Supabase did not confirm this email. Check that the code is current and the Confirm signup email template contains the OTP token.' });
  supabase.setSessionCookie(res, session);
  return res.status(200).json({ ok: true, user: supabase.publicUser(session.user), message: 'Email verified.' });
}, { protect: false });
