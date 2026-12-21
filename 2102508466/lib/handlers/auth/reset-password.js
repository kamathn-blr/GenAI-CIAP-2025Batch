const { handler, supabase } = require('../../core');

module.exports = handler(['POST'], async (req, res) => {
  const { email, otp, newPassword } = req.body || {};
  if (typeof email !== 'string' || email.length > 254 || typeof otp !== 'string' || !/^\d{6,10}$/.test(otp) || typeof newPassword !== 'string') return res.status(400).json({ error: 'validation_error', message: 'Email, numeric recovery code, and new password are required.' });
  if (newPassword.length < 8 || newPassword.length > 128) return res.status(400).json({ error: 'validation_error', message: 'Password must be between 8 and 128 characters.' });
  let session;
  try { session = await supabase.verifyOtp(email.trim().toLowerCase(), otp, 'recovery'); }
  catch (error) {
    if ([400, 401, 403].includes(error.status)) return res.status(400).json({ error: 'invalid_otp', message: 'That recovery code is incorrect or expired. Request a new password reset email and try again.' });
    throw error;
  }
  if (!session.access_token) return res.status(400).json({ error: 'recovery_incomplete', message: 'Supabase did not verify the recovery code.' });
  await supabase.updatePassword(session.access_token, newPassword);
  return res.status(200).json({ ok: true, message: 'Password reset successfully. Please sign in.' });
}, { protect: false });
