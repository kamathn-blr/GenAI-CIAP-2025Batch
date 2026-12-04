const baseUrl = () => process.env.SUPABASE_URL?.replace(/\/$/, '');
const anonKey = () => process.env.SUPABASE_ANON_KEY;
const isLegacyJwtKey = key => typeof key === 'string' && key.split('.').length === 3;

function configurationError() {
  const missing = [];
  if (!baseUrl()) missing.push('SUPABASE_URL');
  if (!anonKey()) missing.push('SUPABASE_ANON_KEY');
  if (missing.length) throw Object.assign(new Error(`Supabase is not configured. Set ${missing.join(' and ')} in the server environment.`), { status: 503 });
}

async function authRequest(path, { method = 'GET', body, accessToken } = {}) {
  configurationError();
  const key = anonKey();
  const response = await fetch(`${baseUrl()}/auth/v1/${path}`, {
    method,
    headers: {
      apikey: key,
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : isLegacyJwtKey(key) ? { Authorization: `Bearer ${key}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(10000)
  });
  const data = response.status === 204 ? null : await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data.msg || data.message || data.error_description || data.error || 'Supabase Auth request failed.';
    const code = data.code || data.error_code;
    const error = new Error(code ? `${message} (${code})` : message);
    error.status = response.status === 429 ? 429 : response.status === 400 || response.status === 422 ? 400 : response.status === 401 ? 401 : response.status === 403 ? 403 : 502;
    error.code = code;
    const retryAfter = response.headers?.get?.('retry-after') ?? data.retry_after ?? data.retry_after_seconds;
    if (retryAfter && Number.isFinite(Number(retryAfter))) error.retryAfter = Number(retryAfter);
    throw error;
  }
  return data;
}

async function signup(email, password, name, redirectTo) {
  const path = redirectTo ? `signup?redirect_to=${encodeURIComponent(redirectTo)}` : 'signup';
  const result = await authRequest(path, { method: 'POST', body: { email, password, data: { name } } });
  // The GoTrue REST endpoint returns an unconfirmed user as the top-level JSON
  // object when email confirmation is enabled. The JS SDK instead wraps it in
  // { user, session }. Normalize both shapes; a null session is expected until
  // the user opens the emailed confirmation link.
  if (result?.user) return result;
  if (result && typeof result.id === 'string' && typeof result.email === 'string') {
    return { user: result, session: null };
  }
  return result;
}
const isEmailVerified = user => Boolean(user?.email_confirmed_at || user?.confirmed_at);
const passwordLogin = (email, password) => authRequest('token?grant_type=password', { method: 'POST', body: { email, password } });
const verifyOtp = (email, token, type = 'signup') => authRequest('verify', { method: 'POST', body: { email, token, type } });
const withRedirect = (path, redirectTo) => redirectTo ? `${path}?redirect_to=${encodeURIComponent(redirectTo)}` : path;
const resendOtp = (email, type = 'signup', redirectTo) => authRequest(withRedirect('resend', redirectTo), { method: 'POST', body: { email, type } });
const recover = (email, redirectTo) => authRequest(withRedirect('recover', redirectTo), { method: 'POST', body: { email } });
const updatePassword = (accessToken, password) => authRequest('user', { method: 'PUT', accessToken, body: { password } });
const getUser = accessToken => authRequest('user', { accessToken });
const refreshSession = refreshToken => authRequest('token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: refreshToken } });
const logout = accessToken => authRequest('logout', { method: 'POST', accessToken });

function sessionCookieValue(session) {
  return Buffer.from(JSON.stringify({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_at: session.expires_at || Math.floor(Date.now() / 1000) + Number(session.expires_in || 3600)
  })).toString('base64url');
}
function parseSessionCookie(value) {
  try {
    const session = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
    return session.access_token && session.refresh_token ? session : null;
  } catch { return null; }
}
function setSessionCookie(res, session) {
  const secure = process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production';
  // Keep the HttpOnly cookie until the refresh token's normal inactivity window;
  // the access token itself is checked and rotated on each authenticated request.
  const maxAge = 30 * 24 * 60 * 60;
  res.setHeader('Set-Cookie', `session=${sessionCookieValue(session)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`);
}
function clearSessionCookie(res) {
  const secure = process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production';
  res.setHeader('Set-Cookie', `session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? '; Secure' : ''}`);
}
function publicUser(user) {
  return user ? { id: user.id, email: user.email, name: user.user_metadata?.name || user.user_metadata?.full_name || user.email?.split('@')[0] } : null;
}

module.exports = { authRequest, signup, isEmailVerified, passwordLogin, verifyOtp, resendOtp, recover, updatePassword, getUser, refreshSession, logout, parseSessionCookie, setSessionCookie, clearSessionCookie, publicUser, isLegacyJwtKey };
