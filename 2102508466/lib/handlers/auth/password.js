const { handler, supabase } = require('../../core');

module.exports = handler(['POST'], async (req, res) => {
  if (req.authMethod !== 'supabase_auth' || !req.authToken) {
    return res.status(401).json({ error: 'session_required', message: 'Open a valid password reset link before choosing a new password.' });
  }
  const { newPassword, confirmPassword } = req.body || {};
  if (typeof newPassword !== 'string' || newPassword.length < 8 || newPassword.length > 128) {
    return res.status(400).json({ error: 'validation_error', message: 'Password must be between 8 and 128 characters.' });
  }
  if (typeof confirmPassword !== 'string' || confirmPassword !== newPassword) {
    return res.status(400).json({ error: 'password_mismatch', message: 'The new password and confirmation do not match.' });
  }
  try { await supabase.updatePassword(req.authToken, newPassword); }
  catch (error) {
    if (error.status === 429) return res.status(429).json({ error: 'rate_limit_exceeded', message: 'Supabase temporarily limited password changes. Wait before trying again.' });
    if ([400, 401, 403].includes(error.status)) return res.status(400).json({ error: 'password_update_failed', message: 'The reset link has expired. Request a new password reset link and try again.' });
    throw error;
  }
  return res.status(200).json({ ok: true, user: req.user, message: 'Password updated. You are signed in.' });
});
