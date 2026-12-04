const { handler, storage, supabase } = require('../../core');
const authRedirect = require('../../auth-redirect');

module.exports = handler(['POST'], async (req, res) => {
  const { email } = req.body || {};
  if (typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'validation_error', message: 'Valid email is required.' });
  const normalizedEmail = email.trim().toLowerCase();
  // Mirror Supabase's per-user password-reset cooldown, and prevent the UI or
  // another client from generating duplicate email requests during that window.
  const limit = await storage.checkRateLimit(`password-recovery-email:${normalizedEmail}`, 1, 60);
  if (!limit.allowed) {
    const retryAfter = Math.max(1, Math.ceil(limit.reset - Date.now() / 1000));
    res.setHeader('Retry-After', String(retryAfter));
    return res.status(429).json({ error: 'email_rate_limited', retry_after_seconds: retryAfter, message: 'A password reset email was requested recently. Wait for the cooldown before requesting another link.' });
  }
  try { await supabase.recover(normalizedEmail, authRedirect(req)); }
  catch (error) {
    if (error.status === 429) {
      const emailQuotaReached = error.code === 'over_email_send_rate_limit';
      const upstreamRetry = Number(error.retryAfter);
      const retryAfter = Number.isFinite(upstreamRetry) && upstreamRetry > 0 ? Math.min(86400, Math.ceil(upstreamRetry)) : emailQuotaReached ? 3600 : null;
      if (retryAfter) res.setHeader('Retry-After', String(retryAfter));
      const message = error.code === 'over_email_send_rate_limit'
        ? 'Supabase Auth has reached its project-wide email quota. Wait for the quota to replenish (up to one hour) before requesting another reset link.'
        : 'Supabase temporarily limited password recovery emails. Wait before requesting another link; the app will not retry automatically.';
      return res.status(429).json({ error: 'email_rate_limited', code: error.code || undefined, retry_after_seconds: retryAfter || undefined, message });
    }
    throw error;
  }
  return res.status(200).json({ ok: true, message: 'If an account exists, Supabase Auth sent a password reset link.' });
}, { protect: false });
