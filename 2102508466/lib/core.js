const crypto = require('crypto');
const dns = require('dns').promises;
const net = require('net');
const storage = require('./storage');
const supabase = require('./supabase');
const db = require('./db');

function parseCookies(req) {
  const header = req.headers.cookie;
  if (!header) return {};
  const list = {};
  header.split(';').forEach(cookie => {
    const parts = cookie.split('=');
    list[parts.shift().trim()] = decodeURIComponent(parts.join('='));
  });
  return list;
}

// ---------- HTTP helpers & Dual Auth (Session OR API Key) ----------
function handler(methods, fn, { protect = true, needAuth = true } = {}) {
  return async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-API-Key, Authorization');
    res.setHeader('Access-Control-Allow-Methods', methods.join(',') + ',OPTIONS');
    if (req.method === 'OPTIONS') return res.status(204).end();
    if (!methods.includes(req.method))
      return res.status(405).json({ error: 'method_not_allowed', allowed: methods });

    try {
      if (protect && needAuth) {
        const authResult = await authenticate(req, res);
        if (!authResult) return;
        req.user = authResult.user;
        req.authMethod = authResult.method;
        req.authToken = authResult.accessToken;
      }
      await fn(req, res);
    }
    catch (e) {
      const status = e.status || (e instanceof SyntaxError || /invalid json/i.test(e.message) ? 400 : 500);
      const production = process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production';
      if (!production || status >= 500) console.error('[API error]', req.method, req.url?.split('?')[0], status, e.message);
      res.status(status).json({ error: status === 400 ? 'invalid_json' : status === 503 ? 'service_not_configured' : 'internal_error', message: production && status !== 503 ? 'The request could not be completed.' : e.message });
    }
  };
}

// Supabase Auth session cookie first, then external API-key authentication.
async function authenticate(req, res) {
  const cookies = parseCookies(req);
  if (cookies.session) {
    let session = supabase.parseSessionCookie(cookies.session);
    if (session) {
      try {
        let authUser = await supabase.getUser(session.access_token);
        if (authUser?.id && supabase.isEmailVerified(authUser)) {
          return { method: 'supabase_auth', user: supabase.publicUser(authUser), accessToken: session.access_token };
        }
      } catch (error) {
        if (error.status !== 401) throw error;
        try {
          const refreshed = await supabase.refreshSession(session.refresh_token);
          session = { access_token: refreshed.access_token, refresh_token: refreshed.refresh_token, expires_at: refreshed.expires_at || Math.floor(Date.now() / 1000) + refreshed.expires_in };
          const authUser = await supabase.getUser(session.access_token);
          if (authUser?.id && supabase.isEmailVerified(authUser)) {
            supabase.setSessionCookie(res, session);
            return { method: 'supabase_auth', user: supabase.publicUser(authUser), accessToken: session.access_token };
          }
        } catch (refreshError) {
          if (refreshError.status === 503) throw refreshError;
        }
      }
    }
  }

  // 2. X-API-Key or Bearer
  const rawHeader = Array.isArray(req.headers['x-api-key']) ? req.headers['x-api-key'][0] : req.headers['x-api-key'];
  const authHeader = Array.isArray(req.headers.authorization) ? req.headers.authorization[0] : req.headers.authorization;
  const key = rawHeader || (authHeader || '').replace(/^Bearer\s+/i, '');

  if (!key) {
    res.status(401).json({ error: 'missing_api_key', message: 'Send a valid session cookie or X-API-Key header' });
    return false;
  }

  const keyHash = crypto.createHash('sha256').update(key).digest('hex');
  const keyBuf = Buffer.from(key);
  const hashedKeys = (process.env.API_KEY_HASHES || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  const legacyKeys = (process.env.API_KEYS || '').split(',').map(s => s.trim()).filter(Boolean);
  const ok = hashedKeys.some(hash => hash.length === keyHash.length && crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(keyHash))) || legacyKeys.some(k => {
    const kBuf = Buffer.from(k);
    return kBuf.length === keyBuf.length && crypto.timingSafeEqual(kBuf, keyBuf);
  });

  if (!ok) {
    res.status(403).json({ error: 'invalid_api_key' });
    return false;
  }

  return { method: 'api_key', user: { id: `api_${keyHash}`, email: `api:${keyHash}`, name: 'External API client', role: 'api' } };
}

// ---------- Allergen Detection & Validation ----------
const ALLERGEN_KEYWORDS = {
  peanuts: ['peanut', 'peanuts', 'groundnut', 'groundnuts', 'peanut butter', 'groundnut oil'],
  peanut: ['peanut', 'peanuts', 'groundnut', 'groundnuts', 'peanut butter', 'groundnut oil'],
  dairy: ['milk', 'curd', 'yogurt', 'yoghurt', 'paneer', 'ghee', 'butter', 'cheese', 'cream', 'raita', 'buttermilk', 'whey', 'dahi', 'makkhan', 'malai', 'lassi'],
  milk: ['milk', 'curd', 'yogurt', 'yoghurt', 'paneer', 'ghee', 'butter', 'cheese', 'cream', 'raita', 'buttermilk', 'whey', 'dahi'],
  eggs: ['egg', 'eggs', 'egg white', 'egg yolk', 'albumin', 'mayonnaise'],
  egg: ['egg', 'eggs', 'egg white', 'egg yolk', 'albumin', 'mayonnaise'],
  gluten: ['wheat', 'barley', 'rye', 'maida', 'atta', 'semolina', 'sooji', 'suji', 'gluten'],
  soy: ['soy', 'soya', 'tofu', 'edamame', 'soy sauce', 'soy milk', 'tempeh'],
  nuts: ['almond', 'cashew', 'walnut', 'pistachio', 'hazelnut', 'pecan', 'badam', 'kaju', 'akhrot', 'pista'],
  tree_nuts: ['almond', 'cashew', 'walnut', 'pistachio', 'hazelnut', 'pecan', 'badam', 'kaju', 'akhrot', 'pista'],
  fish: ['fish', 'salmon', 'tuna', 'cod', 'tilapia', 'mackerel', 'sardine', 'anchovy'],
  shellfish: ['shrimp', 'prawn', 'crab', 'lobster', 'clam', 'oyster', 'mussel', 'scallop'],
  sesame: ['sesame', 'til', 'tahini']
};

function findAllergenViolations(plan, declaredAllergies = []) {
  if (!plan || !Array.isArray(plan.days) || !Array.isArray(declaredAllergies) || declaredAllergies.length === 0) {
    return [];
  }
  const keywordsToWatch = new Map();
  declaredAllergies.forEach(a => {
    const norm = String(a).toLowerCase().trim();
    const mapped = ALLERGEN_KEYWORDS[norm] || [norm];
    mapped.forEach(kw => {
      if (!keywordsToWatch.has(kw)) keywordsToWatch.set(kw, norm);
    });
  });

  const violations = [];
  plan.days.forEach(day => {
    (day.meals || []).forEach(meal => {
      const texts = [
        { source: 'meal name', value: meal.name || '' },
        ...(meal.ingredients || []).map(ing => ({ source: 'ingredient', value: String(ing) })),
        { source: 'prep', value: meal.prep || '' }
      ];

      for (const item of texts) {
        const lower = item.value.toLowerCase();
        for (const [kw, allergenCategory] of keywordsToWatch.entries()) {
          // Exclude benign plant-based mentions like 'coconut milk', 'almond milk', 'peanut-free'
          if (kw === 'milk' && (lower.includes('coconut milk') || lower.includes('almond milk') || lower.includes('soy milk') || lower.includes('oat milk') || lower.includes('cashew milk'))) {
            const stripped = lower.replace(/(?:coconut|almond|soy|soya|oat|cashew|rice|hemp)\s+milk/g, '');
            const regex = new RegExp(`\\b${kw}\\b`, 'i');
            if (!regex.test(stripped)) continue;
          }
          if (kw === 'curd' && lower.includes('curd-alternative')) continue;
          if (kw === 'yogurt' && (lower.includes('soy yogurt') || lower.includes('coconut yogurt') || lower.includes('dairy-free yogurt'))) continue;
          if (kw === 'peanut' && (lower.includes('peanut alternative') || lower.includes('peanut-free') || lower.includes('peanuts alternative'))) continue;

          const regex = new RegExp(`\\b${kw}\\b`, 'i');
          if (regex.test(lower)) {
            violations.push({
              allergen: allergenCategory,
              keyword: kw,
              day: day.day,
              meal: meal.name,
              source: item.source,
              snippet: item.value
            });
          }
        }
      }
    });
  });
  return violations;
}

// ---------- Nutrition maths (Mifflin-St Jeor) & Safety Guardrails ----------
const ACTIVITY = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, athlete: 1.9 };

function validateProfile(p) {
  if (!p || typeof p !== 'object') return 'profile object is required';
  const n = (v, a, b) => typeof v === 'number' && !isNaN(v) && v >= a && v <= b;
  if (!n(p.age, 10, 100)) return 'age must be a number between 10 and 100';
  if (!['male', 'female'].includes(p.sex)) return "sex must be 'male' or 'female'";
  if (!n(p.heightCm, 100, 230)) return 'heightCm must be between 100 and 230';
  if (!n(p.weightKg, 30, 250)) return 'weightKg must be between 30 and 250';
  if (!ACTIVITY[p.activity]) return `activity must be one of: ${Object.keys(ACTIVITY).join(', ')}`;

  const allowedGoals = ['lose', 'maintain', 'gain', 'build_muscle'];
  if (!allowedGoals.includes(p.goal)) return `goal must be one of: ${allowedGoals.join(', ')}`;

  // --- GUARDRAIL 1: Under 18 cannot have calorie deficit ---
  if (p.age < 18 && p.goal === 'lose') {
    return 'Safety guardrail: Individuals under 18 years of age cannot be placed on a caloric deficit. Please select "maintain" or "gain" for healthy adolescent development.';
  }

  // --- GUARDRAIL 2: BMI < 18.5 and goal "lose" is blocked ---
  const bmi = +(p.weightKg / ((p.heightCm / 100) ** 2)).toFixed(1);
  if (bmi < 18.5 && p.goal === 'lose') {
    return `Safety guardrail: Current BMI is ${bmi} (underweight, BMI < 18.5). Weight loss caloric restriction is medically prohibited. Calorie goal must be maintain or gain.`;
  }

  return null;
}

function getMedicalDisclaimer(p) {
  const conditions = Array.isArray(p.medical_conditions) ? p.medical_conditions.filter(c => c && c !== 'none') : [];
  const needsNotice = conditions.length > 0 || p.age < 18 || p.age > 60;
  if (!needsNotice) return null;
  return 'Medical notice: This meal plan is generated for general dietary informational purposes and does not constitute clinical nutrition therapy or individual medical advice. Because of your specified health profile/age, please consult your physician or registered dietitian before making significant dietary changes.';
}

function calcTargets(p) {
  const bmr = 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'male' ? 5 : -161);
  const tdee = bmr * ACTIVITY[p.activity];

  // Adjust goal for under 18 safeguard if needed
  let effectiveGoal = p.goal;
  if (p.age < 18 && effectiveGoal === 'lose') effectiveGoal = 'maintain';

  const adj = { lose: -500, maintain: 0, gain: 300, build_muscle: 250 }[effectiveGoal] || 0;

  // Calorie floors: never go below 1500 for male, 1200 for female
  const floor = p.sex === 'male' ? 1500 : 1200;
  const calories = Math.max(floor, Math.round(tdee + adj));

  const protein_g = Math.round(p.weightKg * (effectiveGoal === 'gain' || effectiveGoal === 'build_muscle' ? 2.0 : 1.6));
  const fat_g = Math.round((calories * 0.27) / 9);
  const carbs_g = Math.max(0, Math.round((calories - protein_g * 4 - fat_g * 9) / 4));
  const bmi = +(p.weightKg / ((p.heightCm / 100) ** 2)).toFixed(1);

  // Daily water target: roughly 35ml per kg of body weight
  const water_ml = Math.round(p.weightKg * 35);
  const water_liters = +(water_ml / 1000).toFixed(1);

  return { bmi, bmr: Math.round(bmr), tdee: Math.round(tdee), calories, protein_g, carbs_g, fat_g, water_liters, effective_goal: effectiveGoal };
}

// ---------- Gemini (direct REST integration) ----------
async function gemini(prompt) {
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  if (!process.env.GEMINI_API_KEY) throw Object.assign(new Error('GEMINI_API_KEY not configured'), { status: 500 });
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.7 }
    })
  });
  const data = await r.json();
  if (!r.ok) throw Object.assign(new Error(data.error?.message || 'Gemini request failed'), { status: 502 });
  const text = data.candidates?.[0]?.content?.parts?.filter(x => !x.thought && x.text).map(x => x.text).join('') || '';
  if (!text.trim()) throw Object.assign(new Error('Gemini returned an empty response'), { status: 502 });
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  try {
    return { model, json: JSON.parse(cleaned) };
  } catch {
    throw Object.assign(new Error('Gemini returned invalid JSON'), { status: 502 });
  }
}

// ---------- Persistent webhook registrations (HMAC-signed JSON POST) ----------
const HOOK_PREFIX = 'webhook:';
const hooks = {
  async get(id, owner = 'api') { return storage.get(`${HOOK_PREFIX}${owner}:${id}`); },
  async set(id, hook, owner = 'api') { await storage.set(`${HOOK_PREFIX}${owner}:${id}`, hook); return this; },
  async delete(id, owner = 'api') {
    if (!(await storage.get(`${HOOK_PREFIX}${owner}:${id}`))) return false;
    await storage.del(`${HOOK_PREFIX}${owner}:${id}`);
    return true;
  },
  async values(owner = 'api') { return storage.list(`${HOOK_PREFIX}${owner}:`); }
};
const isHttps = u => { try { return new URL(u).protocol === 'https:'; } catch { return false; } };
const isAllowedWebhookUrl = u => {
  try {
    const parsed = new URL(u);
    if (parsed.protocol === 'https:') return true;
    const isLocalDev = process.env.VERCEL_ENV !== 'production';
    return isLocalDev && parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
  } catch { return false; }
};
async function dispatch(event, data, extraUrls = [], user = null, accessToken = null) {
  const authUser = user && user.role !== 'api' && user.id ? user : null;
  const owner = typeof user === 'string' ? user : user?.email || 'api';
  const registrations = authUser
    ? (await db.adminSelect('webhook_configurations', { user_id: `eq.${user.id}`, active: 'eq.true', select: 'id,destination,events' })).map(h => ({ id: h.id, url: h.destination, events: h.events }))
    : await hooks.values(owner);
  const matched = registrations.filter(h => (h.events || []).includes(event));
  const urls = [...new Set([...matched.map(h => h.url), ...extraUrls])];
  if (urls.length === 0) return [];
  const body = JSON.stringify({ id: crypto.randomUUID(), event, created_at: new Date().toISOString(), data });
  if (!process.env.WEBHOOK_SECRET) throw Object.assign(new Error('WEBHOOK_SECRET is not configured'), { status: 503 });
  const sig = crypto.createHmac('sha256', process.env.WEBHOOK_SECRET).update(body).digest('hex');
  const results = await Promise.allSettled(urls.map(async url => {
    let status = null, error = null, attempts = 0;
    try {
      const destination = new URL(url);
      if (!isAllowedWebhookUrl(url) || destination.username || destination.password) throw new Error('invalid_destination');
      const records = await dns.lookup(destination.hostname, { all: true, verbatim: true });
      if (!records.length || records.some(record => isPrivateAddress(record.address))) throw new Error('invalid_destination');
    } catch {
      const delivery = { url, event, error: 'invalid_destination', attempts: 0, delivered_at: new Date().toISOString() };
      await logDelivery(authUser, owner, matched.find(h => h.url === url)?.id, delivery);
      return delivery;
    }
    for (; attempts < 3; attempts++) {
      try {
        const r = await fetch(url, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
          headers: { 'Content-Type': 'application/json', 'X-Webhook-Event': event, 'X-Webhook-Signature': `sha256=${sig}` }, body });
        status = r.status;
        if (r.ok) { error = null; attempts += 1; break; }
        error = `http_${r.status}`;
      } catch { error = 'delivery_failed'; }
      if (attempts < 2) await new Promise(resolve => setTimeout(resolve, (attempts + 1) * 250));
    }
    const delivery = { url, event, status, error, attempts, delivered_at: new Date().toISOString() };
    await logDelivery(authUser, owner, matched.find(h => h.url === url)?.id, delivery);
    return delivery;
  }));
  return results.map((r, i) => r.status === 'fulfilled' ? r.value : { url: urls[i], error: 'delivery_failed' });
}

async function logDelivery(authUser, owner, configurationId, delivery) {
  if (authUser) {
    await db.adminInsert('webhook_logs', [{
      user_id: authUser.id, configuration_id: configurationId || null,
      event: delivery.event, destination: delivery.url, status_code: delivery.status || null,
      attempt_count: delivery.attempts || 0, response_excerpt: delivery.error || null
    }]);
    return;
  }
  await storage.set(`webhook_log:${owner}:${crypto.randomUUID()}`, delivery, 90 * 24 * 60 * 60);
}

function isPrivateAddress(address) {
  if (net.isIPv4(address)) {
    const [a, b] = address.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  if (net.isIPv6(address)) {
    const normalized = address.toLowerCase();
    return normalized === '::' || normalized === '::1' || normalized.startsWith('fc') ||
      normalized.startsWith('fd') || normalized.startsWith('fe8') || normalized.startsWith('fe9') ||
      normalized.startsWith('fea') || normalized.startsWith('feb') || normalized.startsWith('::ffff:127.') ||
      normalized.startsWith('::ffff:10.') || normalized.startsWith('::ffff:192.168.');
  }
  return true;
}

module.exports = {
  handler,
  authenticate,
  parseCookies,
  supabase,
  validateProfile,
  getMedicalDisclaimer,
  calcTargets,
  gemini,
  hooks,
  isHttps,
  isAllowedWebhookUrl,
  dispatch,
  ALLERGEN_KEYWORDS,
  findAllergenViolations,
  ACTIVITY,
  crypto,
  storage
};
