const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../lib/core');
const storage = require('../lib/storage');
const supabase = require('../lib/supabase');

function response(status = 200, body = null) {
  return { status, ok: status >= 200 && status < 300, json: async () => body, text: async () => JSON.stringify(body) };
}
function resMock() {
  return { statusCode: 200, headers: {}, body: undefined, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; }, end() { return this; }, setHeader(key, value) { this.headers[key] = value; } };
}
async function invoke(handler, { method = 'GET', body, rawBody, headers = {}, query = {} } = {}) {
  const res = resMock(); await handler({ method, body, rawBody, headers, query }, res); return res;
}
function installBackend() {
  const originalFetch = global.fetch;
  const envNames = ['SUPABASE_URL','SUPABASE_ANON_KEY','SUPABASE_SERVICE_ROLE_KEY','APP_URL','GEMINI_API_KEY','GEMINI_MODEL','WEBHOOK_SECRET','API_KEY_HASHES','API_KEYS'];
  const priorEnv = Object.fromEntries(envNames.map(name => [name, process.env[name]]));
  process.env.SUPABASE_URL = 'https://unit-test.supabase.co';
  process.env.SUPABASE_ANON_KEY = 'unit-anon-key';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'unit-service-role';
  process.env.GEMINI_API_KEY = 'unit-gemini-key';
  const tables = new Map();
  const rateLimits = new Map();
  const usersByEmail = new Map();
  const usersByAccess = new Map();
  const usersByRefresh = new Map();
  const authUrls = [];
  let nextSignupError = null;
  let nextLoginError = null;
  let nextRecoveryError = null;
  let geminiResponses = [];
  const table = name => { if (!tables.has(name)) tables.set(name, []); return tables.get(name); };
  const sessionFor = user => {
    const access = `access-${user.id}`;
    const refresh = `refresh-${user.id}`;
    usersByAccess.set(access, user); usersByRefresh.set(refresh, user);
    return { access_token: access, refresh_token: refresh, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now()/1000)+3600, user };
  };
  const bearer = init => String(init.headers?.Authorization || init.headers?.authorization || '').replace(/^Bearer\s+/i,'');
  const matches = (row, params) => {
    for (const [key, value] of params.entries()) {
      if (['select','order','limit','offset','on_conflict'].includes(key)) continue;
      if (value.startsWith('eq.') && String(row[key]) !== value.slice(3)) return false;
      if (value.startsWith('in.(') && !value.slice(4,-1).split(',').includes(String(row[key]))) return false;
    }
    return true;
  };
  global.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    if (url.hostname === 'generativelanguage.googleapis.com') {
      const next = geminiResponses.length ? geminiResponses.shift() : { days: [{ day: 1, meals: [] }], shopping_list: [], tips: [] };
      const content = typeof next === 'string' ? next : JSON.stringify(next);
      return response(200, { candidates: [{ content: { parts: [{ text: content }] } }] });
    }
    if (url.hostname === 'unit-test.supabase.co' && url.pathname.startsWith('/auth/v1/')) {
      authUrls.push(url);
      const endpoint = url.pathname.slice('/auth/v1/'.length);
      const body = init.body ? JSON.parse(init.body) : {};
      if (endpoint === 'signup' && init.method === 'POST') {
        if (nextSignupError) { const error = nextSignupError; nextSignupError = null; return response(error.status, error.body); }
        const user = { id: crypto.randomUUID(), email: body.email, email_confirmed_at: null, user_metadata: body.data || {} };
        usersByEmail.set(user.email, user); return response(200, user);
      }
      if (endpoint === 'verify' && init.method === 'POST') {
        if (!['123456','12345678'].includes(body.token)) return response(403, { msg: 'Invalid token', code: 'otp_expired' });
        const user = usersByEmail.get(body.email) || { id: crypto.randomUUID(), email: body.email, user_metadata: {} };
        user.email_confirmed_at = new Date().toISOString(); usersByEmail.set(user.email, user);
        return response(200, sessionFor(user));
      }
      if (endpoint === 'token' && url.searchParams.get('grant_type') === 'password') {
        if (nextLoginError) { const error = nextLoginError; nextLoginError = null; return response(error.status, error.body); }
        const user = usersByEmail.get(body.email);
        if (!user || !user.email_confirmed_at || body.password !== (user.testPassword || 'correct-horse')) return response(400, { msg: user && !user.email_confirmed_at ? 'Email not confirmed' : 'Invalid login credentials', code: user && !user.email_confirmed_at ? 'email_not_confirmed' : 'invalid_credentials' });
        return response(200, sessionFor(user));
      }
      if (endpoint === 'token' && url.searchParams.get('grant_type') === 'refresh_token') {
        const user = usersByRefresh.get(body.refresh_token); return user ? response(200, sessionFor(user)) : response(400, { msg: 'Invalid refresh token' });
      }
      if (endpoint === 'user' && init.method === 'GET') {
        const user = usersByAccess.get(bearer(init)); return user ? response(200, user) : response(401, { msg: 'Invalid JWT' });
      }
      if (endpoint === 'user' && init.method === 'PUT') {
        const user = usersByAccess.get(bearer(init));
        if (user) user.testPassword = body.password;
        return response(200, { id: user?.id });
      }
      if (endpoint === 'recover' && nextRecoveryError) { const error = nextRecoveryError; nextRecoveryError = null; return response(error.status, error.body); }
      if (endpoint === 'recover' || endpoint === 'resend' || endpoint === 'logout') return response(200, {});
      return response(404, { msg: 'Unknown mock Auth route' });
    }
    if (url.hostname === 'unit-test.supabase.co' && url.pathname.startsWith('/rest/v1/')) {
      const name = url.pathname.slice('/rest/v1/'.length);
      const params = url.searchParams;
      const token = bearer(init);
      const authUser = usersByAccess.get(token);
      const isAdmin = token === 'unit-service-role' || init.headers?.apikey === 'unit-service-role';
      const rows = table(name);
      if (name === 'rpc/increment_rate_limit' && init.method === 'POST') {
        const { counter_key } = JSON.parse(init.body || '{}');
        const count = (rateLimits.get(counter_key) || 0) + 1;
        rateLimits.set(counter_key, count);
        return response(200, count);
      }
      if (init.method === 'GET' || !init.method) {
        let selected = rows.filter(row => matches(row, params));
        if (!isAdmin) {
          if (!authUser) return response(401, { message: 'JWT required' });
          selected = selected.filter(row => !row.user_id || row.user_id === authUser.id);
        }
        const order = params.get('order');
        if (order) { const [key, direction] = order.split('.'); selected.sort((a,b) => String(a[key]).localeCompare(String(b[key])) * (direction === 'desc' ? -1 : 1)); }
        const offset = Number(params.get('offset') || 0), limit = Number(params.get('limit') || selected.length);
        return response(200, selected.slice(offset, offset + limit));
      }
      if (init.method === 'POST') {
        const incoming = JSON.parse(init.body || 'null');
        const additions = Array.isArray(incoming) ? incoming : [incoming];
        for (const item of additions) {
          if (!isAdmin && (!authUser || item.user_id !== authUser.id)) return response(403, { message: 'RLS policy rejected row' });
          const conflict = params.get('on_conflict');
          const matchKeys = conflict?.split(',') || [];
          const existing = matchKeys.length ? rows.find(row => matchKeys.every(key => row[key] === item[key])) : null;
          if (existing && init.headers?.Prefer?.includes('resolution=merge-duplicates')) Object.assign(existing, item);
          else rows.push({ id: item.id || crypto.randomUUID(), created_at: new Date().toISOString(), ...item });
        }
        return response(201, init.headers?.Prefer?.includes('return=representation') ? additions : null);
      }
      if (init.method === 'DELETE') {
        const remaining = rows.filter(row => !matches(row, params) || (!isAdmin && row.user_id !== authUser?.id));
        rows.splice(0, rows.length, ...remaining); return response(204, null);
      }
      return response(405, {});
    }
    return response(404, { error: 'unmocked_request' });
  };
  return {
    tables, table, usersByEmail, usersByAccess, authUrls, sessionFor,
    setSignupError(status, body) { nextSignupError = { status, body }; },
    setLoginError(status, body) { nextLoginError = { status, body }; },
    setRecoveryError(status, body) { nextRecoveryError = { status, body }; },
    setGemini(values) { geminiResponses = values.slice(); },
    restore() { global.fetch = originalFetch; for (const name of envNames) priorEnv[name] === undefined ? delete process.env[name] : process.env[name] = priorEnv[name]; }
  };
}
function sessionRequest(session, method = 'GET', body, query = {}) {
  const res = resMock(); supabase.setSessionCookie(res,session);
  return { method, body, query, headers: { cookie: res.headers['Set-Cookie'].split(';')[0] } };
}

const profileA = { age: 30, sex: 'female', heightCm: 165, weightKg: 60, activity: 'moderate', goal: 'maintain', name: 'A', diet: 'vegetarian', cuisine: 'South Indian', allergies: ['peanuts'], disliked: ['mushrooms'], medical_conditions: [] };

test('nutrition targets and safety guardrails are deterministic', () => {
  const targets = core.calcTargets(profileA);
  assert.equal(targets.bmi, 22); assert.equal(targets.water_liters, 2.1);
  assert.equal(core.validateProfile(profileA), null);
  assert.match(core.validateProfile({ ...profileA, age: 16, goal: 'lose' }), /under 18/i);
  assert.match(core.validateProfile({ ...profileA, weightKg: 45, goal: 'lose' }), /underweight/i);
});

test('allergen scanner catches forbidden ingredients', () => {
  const plan = { days: [{ day: 1, meals: [{ name: 'Oatmeal', ingredients: ['peanut butter'], prep: 'Stir' }] }] };
  assert.ok(core.findAllergenViolations(plan, ['peanuts']).length >= 1);
  assert.equal(core.findAllergenViolations(plan, []).length, 0);
});

test('Supabase Auth cookie preserves refresh session and public user shape', () => {
  const session = { access_token: 'access', refresh_token: 'refresh', expires_at: Math.floor(Date.now()/1000)+3600 };
  const request = sessionRequest(session);
  assert.deepEqual(supabase.parseSessionCookie(request.headers.cookie.slice('session='.length)), session);
  assert.deepEqual(supabase.publicUser({ id: 'u', email: 'u@example.com', user_metadata: { name: 'User' } }), { id: 'u', email: 'u@example.com', name: 'User' });
  assert.equal(supabase.parseSessionCookie('corrupt'), null);
});

test('new opaque Supabase API keys use apikey headers without bearer credentials', async () => {
  const originalFetch = global.fetch;
  const env = Object.fromEntries(['SUPABASE_URL','SUPABASE_ANON_KEY','SUPABASE_SERVICE_ROLE_KEY'].map(name => [name, process.env[name]]));
  process.env.SUPABASE_URL = 'https://unit-test.supabase.co';
  process.env.SUPABASE_ANON_KEY = 'sb_publishable_unit_test';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_unit_test';
  const calls = [];
  global.fetch = async (url, options) => { calls.push({ url, headers: options.headers }); return response(200, []); };
  try {
    await supabase.authRequest('settings');
    await require('../lib/db').adminSelect('app_kv', { limit: '0' });
    assert.equal(calls[0].headers.apikey, 'sb_publishable_unit_test');
    assert.equal(calls[0].headers.Authorization, undefined);
    assert.equal(calls[1].headers.apikey, 'sb_secret_unit_test');
    assert.equal(calls[1].headers.Authorization, undefined);
  } finally {
    global.fetch = originalFetch;
    for (const [name, value] of Object.entries(env)) value === undefined ? delete process.env[name] : process.env[name] = value;
  }
});

test('Supabase Auth signup, OTP verification, and password login use GoTrue', async () => {
  const backend = installBackend();
  try {
    const email = `auth-${crypto.randomUUID()}@example.com`;
    const signup = require('../lib/handlers/auth/signup');
    process.env.APP_URL = 'http://localhost:3000';
    const pending = await invoke(signup, { method: 'POST', headers: { origin: 'http://localhost:5173', host: 'localhost:5173', 'x-forwarded-proto': 'http' }, body: { email, password: 'correct-horse', name: 'Auth User' } });
    assert.equal(pending.statusCode, 201); assert.equal(pending.body.pending_verification, true); assert.equal(pending.body.otp, undefined);
    assert.equal(backend.authUrls.find(url => url.pathname.endsWith('/signup'))?.searchParams.get('redirect_to'), 'http://localhost:3000');
    const login = require('../lib/handlers/auth/login');
    const unverifiedLogin = await invoke(login, { method: 'POST', body: { email, password: 'correct-horse' } });
    assert.equal(unverifiedLogin.statusCode, 403); assert.equal(unverifiedLogin.body.error, 'email_not_verified');
    const verify = require('../lib/handlers/auth/verify-otp');
    const badCode = await invoke(verify, { method: 'POST', body: { email, otp: '00000000' } });
    assert.equal(badCode.statusCode, 400); assert.equal(badCode.body.error, 'invalid_otp');
    const verified = await invoke(verify, { method: 'POST', body: { email, otp: '12345678' } });
    assert.equal(verified.statusCode, 200); assert.match(verified.headers['Set-Cookie'], /HttpOnly/);
    const invalidLogin = await invoke(login, { method: 'POST', body: { email, password: 'wrong-password' } });
    assert.equal(invalidLogin.statusCode, 401); assert.equal(invalidLogin.body.error, 'invalid_credentials');
    const signedIn = await invoke(login, { method: 'POST', body: { email, password: 'correct-horse' } });
    assert.equal(signedIn.statusCode, 200); assert.equal(signedIn.body.user.email, email);
  } finally { backend.restore(); }
});

test('Supabase signup accepts SDK-wrapped unconfirmed user responses with no session', async () => {
  const originalFetch = global.fetch;
  const env = Object.fromEntries(['SUPABASE_URL','SUPABASE_ANON_KEY'].map(name => [name, process.env[name]]));
  process.env.SUPABASE_URL = 'https://unit-test.supabase.co';
  process.env.SUPABASE_ANON_KEY = 'unit-anon-key';
  const user = { id:'wrapped-signup-user', email:'wrapped@example.com', email_confirmed_at:null, user_metadata:{} };
  global.fetch = async () => response(200, { user, session:null });
  try {
    const result = await supabase.signup(user.email, 'correct-horse', 'Wrapped');
    assert.equal(result.user.id, user.id); assert.equal(result.session, null);
    assert.equal(supabase.isEmailVerified(result.user), false);
  } finally {
    global.fetch = originalFetch;
    for (const [name,value] of Object.entries(env)) value === undefined ? delete process.env[name] : process.env[name] = value;
  }
});

test('Supabase confirmation callback validates the confirmed user and creates the app session', async () => {
  const backend = installBackend();
  try {
    const user = { id: crypto.randomUUID(), email: 'link-confirmed@example.com', email_confirmed_at: new Date().toISOString(), user_metadata: { name: 'Link User' } };
    backend.usersByEmail.set(user.email, user);
    const session = backend.sessionFor(user);
    const callback = require('../lib/handlers/auth/callback');
    const headers = { origin: 'http://localhost:3000', host: 'localhost:3000', 'x-forwarded-proto': 'http' };
    const result = await invoke(callback, { method: 'POST', headers, body: { access_token: session.access_token, refresh_token: session.refresh_token, expires_in: 3600, type: 'signup' } });
    assert.equal(result.statusCode, 200); assert.equal(result.body.user.email, user.email); assert.match(result.headers['Set-Cookie'], /HttpOnly/);
    const me = require('../lib/handlers/auth/me');
    const authenticated = await invoke(me, { method: 'GET', headers: { cookie: result.headers['Set-Cookie'].split(';')[0] } });
    assert.equal(authenticated.statusCode, 200); assert.equal(authenticated.body.user.email, user.email);
    const login = require('../lib/handlers/auth/login');
    const signedIn = await invoke(login, { method: 'POST', body: { email: user.email, password: 'correct-horse' } });
    assert.equal(signedIn.statusCode, 200); assert.equal(signedIn.body.user.email, user.email);

    const unverified = backend.sessionFor({ id: crypto.randomUUID(), email: 'pending@example.com', email_confirmed_at: null, user_metadata: {} });
    const rejected = await invoke(callback, { method: 'POST', headers, body: { access_token: unverified.access_token, refresh_token: unverified.refresh_token, type: 'signup' } });
    assert.equal(rejected.statusCode, 403); assert.equal(rejected.body.error, 'email_not_verified');
    const foreignOrigin = await invoke(callback, { method: 'POST', headers: { ...headers, origin: 'https://attacker.example' }, body: { access_token: session.access_token, refresh_token: session.refresh_token, type: 'signup' } });
    assert.equal(foreignOrigin.statusCode, 403); assert.equal(foreignOrigin.body.error, 'invalid_origin');

    const recoverySession = backend.sessionFor(user);
    const recovery = await invoke(callback, { method: 'POST', headers, body: { access_token: recoverySession.access_token, refresh_token: recoverySession.refresh_token, type: 'recovery' } });
    assert.equal(recovery.statusCode, 200); assert.equal(recovery.body.type, 'recovery'); assert.match(recovery.headers['Set-Cookie'], /HttpOnly/);
  } finally { backend.restore(); }
});

test('signup reports duplicate accounts and Supabase email throttling clearly', async () => {
  const backend = installBackend();
  try {
    process.env.APP_URL = 'http://localhost:3000';
    const signup = require('../lib/handlers/auth/signup');
    const request = { method: 'POST', headers: { origin: 'http://localhost:3000', host: 'localhost:3000', 'x-forwarded-proto': 'http' }, body: { email: 'existing@example.com', password: 'correct-horse' } };
    backend.setSignupError(400, { code: 'user_already_exists', msg: 'User already registered' });
    const duplicate = await invoke(signup, request);
    assert.equal(duplicate.statusCode, 409); assert.equal(duplicate.body.error, 'account_exists');
    backend.setSignupError(429, { code: 'over_email_send_rate_limit', msg: 'Email rate limit exceeded' });
    const throttled = await invoke(signup, request);
    assert.equal(throttled.statusCode, 429); assert.equal(throttled.body.error, 'email_rate_limited');
    assert.match(throttled.body.message, /wait before trying again/i);
  } finally { backend.restore(); }
});

test('confirmed password login calls only the password grant and reports 429 as sign-in throttling', async () => {
  const backend = installBackend();
  try {
    const email = 'confirmed-login@example.com';
    backend.usersByEmail.set(email, { id: crypto.randomUUID(), email, email_confirmed_at: new Date().toISOString(), user_metadata: {} });
    const login = require('../lib/handlers/auth/login');
    const valid = await invoke(login, { method: 'POST', body: { email, password: 'correct-horse' } });
    assert.equal(valid.statusCode, 200);
    assert.match(valid.headers['Set-Cookie'], /HttpOnly/);
    assert.deepEqual(backend.authUrls.map(url => url.pathname.split('/').pop()), ['token']);
    assert.ok(backend.authUrls.every(url => !['signup', 'resend', 'verify', 'recover'].includes(url.pathname.split('/').pop())));
    const me = require('../lib/handlers/auth/me');
    const session = await invoke(me, { method: 'GET', headers: { cookie: valid.headers['Set-Cookie'].split(';')[0] } });
    assert.equal(session.statusCode, 200); assert.equal(session.body.user.email, email);
    backend.authUrls.length = 0;

    backend.setLoginError(429, { code: 'over_request_rate_limit', msg: 'Too many requests' });
    const throttled = await invoke(login, { method: 'POST', body: { email, password: 'correct-horse' } });
    assert.equal(throttled.statusCode, 429);
    assert.equal(throttled.body.error, 'login_rate_limited');
    assert.match(throttled.body.message, /password login does not send confirmation emails/i);
    assert.deepEqual(backend.authUrls.map(url => url.pathname.split('/').pop()), ['token']);
  } finally { backend.restore(); }
});

test('auth form ignores a delayed signup response after switching to login', () => {
  const html = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
  assert.match(html, /const requestGeneration = \+\+authRequestGeneration/);
  assert.match(html, /if \(requestGeneration !== authRequestGeneration \|\| submittedMode !== authMode\) return/);
  assert.match(html, /const endpoint = submittedMode === 'signup' \? '\/api\/auth\/signup'.*'\/api\/auth\/login'/);
  assert.match(html, /\$\('authSubmitBtn'\)\.disabled = true/);
  const passwordField = html.indexOf('id="authPassword"');
  const forgotPasswordLink = html.indexOf('id="recoveryLink"');
  const submitButton = html.indexOf('id="authSubmitBtn"');
  assert.ok(passwordField < forgotPasswordLink && forgotPasswordLink < submitButton, 'Forgot Password link appears below the password field and above submit');
  assert.match(html, /id="authPasswordConfirm"/);
});

test('forgot-password UI prevents duplicate submissions and observes Retry-After cooldown', () => {
  const html = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
  assert.match(html, /if \(recoveryRequestInFlight\) return/);
  assert.match(html, /button\.disabled = true/);
  assert.match(html, /requested\.headers\.get\('Retry-After'\)/);
  assert.match(html, /startRecoveryCooldown\(serverCooldown > 0 \? serverCooldown : 60\)/);
});

test('password recovery links return to the configured app and authenticated reset changes password', async () => {
  const backend = installBackend();
  try {
    process.env.APP_URL = 'http://localhost:3000';
    const request = { method: 'POST', headers: { origin: 'http://localhost:5173', host: 'localhost:5173', 'x-forwarded-proto': 'http' }, body: { email: 'recover@example.com' } };
    const forgot = require('../lib/handlers/auth/forgot-password');
    const sent = await invoke(forgot, request);
    assert.equal(sent.statusCode, 200);
    assert.equal(backend.authUrls.find(url => url.pathname.endsWith('/recover'))?.searchParams.get('redirect_to'), 'http://localhost:3000');
    const duplicateRequest = await invoke(forgot, request);
    assert.equal(duplicateRequest.statusCode, 429); assert.equal(duplicateRequest.body.error, 'email_rate_limited');
    assert.equal(backend.authUrls.filter(url => url.pathname.endsWith('/recover')).length, 1, 'cooldown blocks duplicate Supabase recovery requests');

    const user = { id: crypto.randomUUID(), email: 'recover@example.com', email_confirmed_at: new Date().toISOString(), user_metadata: {} };
    backend.usersByEmail.set(user.email, user);
    const session = backend.sessionFor(user);
    const callback = require('../lib/handlers/auth/callback');
    const confirmed = await invoke(callback, { method: 'POST', headers: { origin: 'http://localhost:3000', host: 'localhost:3000', 'x-forwarded-proto': 'http' }, body: { access_token: session.access_token, refresh_token: session.refresh_token, type: 'recovery' } });
    assert.equal(confirmed.statusCode, 200); assert.equal(confirmed.body.type, 'recovery');
    const password = require('../lib/handlers/auth/password');
    const cookie = confirmed.headers['Set-Cookie'].split(';')[0];
    const mismatch = await invoke(password, { method: 'POST', headers: { cookie }, body: { newPassword: 'new-secure-password', confirmPassword: 'different-password' } });
    assert.equal(mismatch.statusCode, 400); assert.equal(mismatch.body.error, 'password_mismatch');
    const updated = await invoke(password, { method: 'POST', headers: { cookie }, body: { newPassword: 'new-secure-password', confirmPassword: 'new-secure-password' } });
    assert.equal(updated.statusCode, 200); assert.equal(updated.body.message, 'Password updated. You are signed in.');
    const login = require('../lib/handlers/auth/login');
    const signedIn = await invoke(login, { method: 'POST', body: { email: user.email, password: 'new-secure-password' } });
    assert.equal(signedIn.statusCode, 200); assert.equal(signedIn.body.user.email, user.email);
  } finally { backend.restore(); }
});

test('password recovery translates Supabase email quota 429 without retrying', async () => {
  const backend = installBackend();
  try {
    process.env.APP_URL = 'http://localhost:3000';
    backend.setRecoveryError(429, { code: 'over_email_send_rate_limit', msg: 'Email send limit reached' });
    const forgot = require('../lib/handlers/auth/forgot-password');
    const result = await invoke(forgot, { method: 'POST', headers: { origin: 'http://localhost:3000', host: 'localhost:3000' }, body: { email: 'quota@example.com' } });
    assert.equal(result.statusCode, 429);
    assert.equal(result.body.code, 'over_email_send_rate_limit');
    assert.equal(result.body.retry_after_seconds, 3600);
    assert.equal(result.headers['Retry-After'], '3600');
    assert.match(result.body.message, /quota to replenish/i);
    assert.equal(backend.authUrls.filter(url => url.pathname.endsWith('/recover')).length, 1);
  } finally { backend.restore(); }
});

test('expired Supabase access tokens refresh through the HttpOnly session cookie', async () => {
  const backend = installBackend();
  try {
    const user = { id:'refresh-user',email:'refresh@example.com',email_confirmed_at:'confirmed',user_metadata:{} };
    const session = backend.sessionFor(user);
    session.access_token = 'expired-access-token';
    const initialCookie = sessionRequest(session).headers.cookie;
    const api = require('../lib/handlers/auth/me');
    const result = await invoke(api,sessionRequest(session));
    assert.equal(result.statusCode,200);
    assert.match(result.headers['Set-Cookie'],/session=/);
    assert.notEqual(result.headers['Set-Cookie'].split(';')[0],initialCookie);
  } finally { backend.restore(); }
});

test('personal profile CRUD writes through RLS-scoped Supabase tables', async () => {
  const backend = installBackend();
  try {
    const userA = { id: '00000000-0000-4000-8000-000000000001', email: 'a@example.com', email_confirmed_at: new Date().toISOString(), user_metadata: { name:'A' } };
    const userB = { id: '00000000-0000-4000-8000-000000000002', email: 'b@example.com', email_confirmed_at: new Date().toISOString(), user_metadata: { name:'B' } };
    const sessionA = backend.sessionFor(userA), sessionB = backend.sessionFor(userB);
    const api = require('../lib/handlers/user/profile');
    const saved = await invoke(api, { ...sessionRequest(sessionA,'POST',profileA) });
    assert.equal(saved.statusCode, 200);
    assert.equal(backend.table('profiles').length, 1);
    assert.equal(backend.table('dietary_preferences').length, 1);
    const other = await invoke(api, sessionRequest(sessionB));
    assert.equal(other.body.profile, null);
    const own = await invoke(api, sessionRequest(sessionA));
    assert.equal(own.body.profile.diet, 'vegetarian');
    assert.deepEqual(own.body.profile.allergies, ['peanuts']);
  } finally { backend.restore(); }
});

test('meal generation uses Gemini and external API key identities remain supported', async () => {
  const backend = installBackend();
  try {
    const rawKey = 'integration-key';
    process.env.API_KEY_HASHES = crypto.createHash('sha256').update(rawKey).digest('hex');
    backend.setGemini([{ days: [{ day: 1, total_calories: 1800, meals: [] }], shopping_list: [], tips: [] }]);
    const api = require('../api/meal-plan');
    const result = await invoke(api, { method:'POST', headers:{ 'x-api-key': rawKey }, body:{ profile:profileA, days:1 } });
    assert.equal(result.statusCode, 201); assert.equal(result.body.plan.days.length, 1);
  } finally { backend.restore(); }
});

test('saved meal plans are stored and isolated by Supabase user ID', async () => {
  const backend = installBackend();
  try {
    const a = backend.sessionFor({ id:'user-a', email:'a@x.test', email_confirmed_at:'yes', user_metadata:{} });
    const b = backend.sessionFor({ id:'user-b', email:'b@x.test', email_confirmed_at:'yes', user_metadata:{} });
    const api = require('../lib/handlers/user/saved-plans');
    const created = await invoke(api, sessionRequest(a,'POST',{ targets:{calories:1800}, plan:{days:[{day:1,meals:[]}],shopping_list:[]} }));
    assert.equal(created.statusCode, 201);
    assert.equal((await invoke(api,sessionRequest(a))).body.plans.length,1);
    assert.equal((await invoke(api,sessionRequest(b))).body.plans.length,0);
  } finally { backend.restore(); }
});

test('progress, meal logs, and shopping lists use their own Supabase tables', async () => {
  const backend = installBackend();
  try {
    const session = backend.sessionFor({ id:'user-progress', email:'p@example.com', email_confirmed_at:'yes', user_metadata:{} });
    const progress = require('../api/progress/entries');
    const savedProgress = await invoke(progress,sessionRequest(session,'POST',{date:'2026-11-30',weightKg:65,waterMl:1800}));
    assert.equal(savedProgress.statusCode,201); assert.equal(backend.table('progress_logs').length,1);
    const meals = require('../api/meal-logs');
    const savedMeal = await invoke(meals,sessionRequest(session,'POST',{date:'2026-11-30',meal:{name:'Dal'},completed:true}));
    assert.equal(savedMeal.statusCode,201); assert.equal(backend.table('meal_logs').length,1);
    const lists = require('../api/shopping-lists');
    await invoke(lists,sessionRequest(session,'POST',{title:'Week',items:['oats','lentils']}));
    assert.equal(backend.table('shopping_lists').length,1);
  } finally { backend.restore(); }
});

test('NutriBot persists bounded chat history in the authenticated user table', async () => {
  const backend = installBackend();
  try {
    const session = backend.sessionFor({ id:'chat-user', email:'chat@example.com', email_confirmed_at:'yes', user_metadata:{} });
    backend.setGemini(['Add lentils for protein.']);
    const api = require('../api/chat');
    const reply = await invoke(api,sessionRequest(session,'POST',{message:'How to add protein?'}));
    assert.equal(reply.statusCode,200); assert.match(reply.body.reply,/lentils/i);
    assert.equal(backend.table('chat_history').length,2);
    assert.equal((await invoke(api,sessionRequest(session))).body.messages.length,2);
  } finally { backend.restore(); }
});

test('Supabase Auth password recovery verifies the recovery OTP before password change', async () => {
  const backend = installBackend();
  try {
    const recover = require('../lib/handlers/auth/forgot-password');
    const result = await invoke(recover,{method:'POST',body:{email:'person@example.com'}});
    assert.equal(result.statusCode,200);
    const reset = require('../lib/handlers/auth/reset-password');
    const changed = await invoke(reset,{method:'POST',body:{email:'person@example.com',otp:'123456',newPassword:'new-password-123'}});
    assert.equal(changed.statusCode,200);
  } finally { backend.restore(); }
});

test('webhook subscriptions use user-scoped configuration rows', async () => {
  const backend = installBackend();
  const originalLookup = require('dns').promises.lookup;
  process.env.WEBHOOK_SECRET = 'unit-webhook-secret';
  require('dns').promises.lookup = async () => [{ address:'93.184.216.34', family:4 }];
  try {
    const session = backend.sessionFor({ id:'hook-user',email:'hook@example.com',email_confirmed_at:'yes',user_metadata:{} });
    const api = require('../api/webhooks/index');
    const created = await invoke(api,sessionRequest(session,'POST',{url:'https://example.org/hook',events:['progress.logged']}));
    assert.equal(created.statusCode,201); assert.equal(backend.table('webhook_configurations').length,1);
    assert.equal((await invoke(api,sessionRequest(session))).body.webhooks.length,1);
  } finally { require('dns').promises.lookup = originalLookup; backend.restore(); delete process.env.WEBHOOK_SECRET; }
});

test('API-key authentication rejects invalid keys and returns JSON status codes', async () => {
  const names = ['API_KEY_HASHES','API_KEYS']; const prior = Object.fromEntries(names.map(name => [name, process.env[name]]));
  process.env.API_KEY_HASHES = crypto.createHash('sha256').update('valid-test-key').digest('hex');
  delete process.env.API_KEYS;
  try {
    const api = require('../lib/handlers/user/profile');
    const missing = await invoke(api, { method: 'GET' });
    assert.equal(missing.statusCode, 401); assert.equal(missing.body.error, 'missing_api_key');
    const invalid = await invoke(api, { method: 'GET', headers: { 'x-api-key': 'wrong-test-key' } });
    assert.equal(invalid.statusCode, 403); assert.equal(invalid.body.error, 'invalid_api_key');
    const wrongMethod = await invoke(api, { method: 'PUT' });
    assert.equal(wrongMethod.statusCode, 405); assert.equal(wrongMethod.body.error, 'method_not_allowed');
    assert.equal(typeof wrongMethod.body.allowed[0], 'string');
  } finally { for (const name of names) prior[name] === undefined ? delete process.env[name] : process.env[name] = prior[name]; }
});

test('webhook receiver verifies HMAC-SHA256 over raw request bytes', async () => {
  const old = process.env.WEBHOOK_SECRET; process.env.WEBHOOK_SECRET = 'synthetic-webhook-secret';
  try {
    const receive = require('../api/webhooks/receive');
    const rawBody = '{ "id":"evt-1", "event":"progress.logged", "data":{} }';
    const signature = 'sha256=' + crypto.createHmac('sha256', process.env.WEBHOOK_SECRET).update(rawBody).digest('hex');
    const valid = await invoke(receive, { method: 'POST', body: JSON.parse(rawBody), rawBody, headers: { 'x-webhook-signature': signature } });
    assert.equal(valid.statusCode, 200); assert.deepEqual(valid.body, { received: true, event: 'progress.logged' });
    const invalid = await invoke(receive, { method: 'POST', body: JSON.parse(rawBody), rawBody, headers: { 'x-webhook-signature': 'sha256=' + '0'.repeat(64) } });
    assert.equal(invalid.statusCode, 401); assert.equal(invalid.body.error, 'invalid_signature');
  } finally { old === undefined ? delete process.env.WEBHOOK_SECRET : process.env.WEBHOOK_SECRET = old; }
});

test('webhook dispatch sends JSON and matching HMAC-SHA256 headers', async () => {
  const originalFetch = global.fetch;
  const originalLookup = require('dns').promises.lookup;
  const oldSecret = process.env.WEBHOOK_SECRET;
  process.env.WEBHOOK_SECRET = 'synthetic-webhook-secret';
  let sent;
  global.fetch = async (url, options) => { sent = { url, ...options }; return response(204); };
  require('dns').promises.lookup = async () => [{ address: '93.184.216.34', family: 4 }];
  try {
    const deliveries = await core.dispatch('progress.logged', { entry: { date: '2026-11-30' } }, ['https://example.org/hook']);
    assert.equal(deliveries[0].status, 204); assert.equal(deliveries[0].attempts, 1);
    assert.equal(sent.headers['X-Webhook-Event'], 'progress.logged');
    assert.equal(sent.headers['Content-Type'], 'application/json');
    const expected = 'sha256=' + crypto.createHmac('sha256', process.env.WEBHOOK_SECRET).update(sent.body).digest('hex');
    assert.equal(sent.headers['X-Webhook-Signature'], expected);
    const parsed = JSON.parse(sent.body);
    assert.equal(parsed.event, 'progress.logged'); assert.equal(parsed.data.entry.date, '2026-11-30');
  } finally {
    global.fetch = originalFetch; require('dns').promises.lookup = originalLookup;
    oldSecret === undefined ? delete process.env.WEBHOOK_SECRET : process.env.WEBHOOK_SECRET = oldSecret;
  }
});

test('missing Supabase credentials produce explicit setup errors', async () => {
  const names = ['SUPABASE_URL','SUPABASE_ANON_KEY']; const old = Object.fromEntries(names.map(name=>[name,process.env[name]]));
  for(const name of names) delete process.env[name];
  try {
    await assert.rejects(() => supabase.getUser('fake-token'), /SUPABASE_URL and SUPABASE_ANON_KEY/);
  } finally { for(const name of names) old[name] === undefined ? delete process.env[name] : process.env[name]=old[name]; }
});

test('migration set contains required tables, RLS rules, and additive API columns', () => {
  const dir = path.join(__dirname,'..','supabase','migrations');
  const files = fs.readdirSync(dir).filter(file=>file.endsWith('.sql')).sort();
  assert.ok(files.length >= 2);
  const sql = files.map(file=>fs.readFileSync(path.join(dir,file),'utf8')).join('\n');
  for(const name of ['profiles','dietary_preferences','meal_plans','meal_logs','progress_logs','chat_history','shopping_lists','api_keys','webhook_configurations','webhook_logs']) assert.match(sql,new RegExp(`create table if not exists public\\.${name}\\b`));
  for(const field of ['request_payload','signing_secret_hash']) assert.match(sql,new RegExp(field));
  assert.match(sql,/auth\.uid\(\)/); assert.match(sql,/enable row level security/i);
});
