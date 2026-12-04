const db = require('./db');

function requireUserSession(req) {
  if (req.authMethod !== 'supabase_auth' || !req.authToken || !req.user?.id) throw Object.assign(new Error('A verified Supabase Auth session is required for personal data.'), { status: 401 });
}

async function getProfile(req) {
  requireUserSession(req);
  const [profiles, preferences] = await Promise.all([
    db.select('profiles', { user_id: `eq.${req.user.id}`, select: '*', limit: '1' }, req.authToken),
    db.select('dietary_preferences', { user_id: `eq.${req.user.id}`, select: '*', limit: '1' }, req.authToken)
  ]);
  const row = profiles?.[0];
  if (!row) return null;
  const dietary = preferences?.[0] || {};
  return {
    age: row.age, sex: row.sex, heightCm: row.height_cm == null ? null : Number(row.height_cm), weightKg: row.weight_kg == null ? null : Number(row.weight_kg), targetWeightKg: row.target_weight_kg == null ? null : Number(row.target_weight_kg),
    activity: row.activity, goal: row.goal, diet: row.diet, cuisine: row.cuisine, budget: row.budget,
    name: row.display_name, allergies: dietary.allergies || [], disliked: dietary.disliked_foods || [],
    medical_conditions: row.medical_restrictions || [], ...(dietary.preferences || {}),
    ...(row.lifestyle || {}), updated_at: row.updated_at
  };
}

async function saveProfile(req, profile) {
  requireUserSession(req);
  const validArray = value => Array.isArray(value) ? value.filter(x => typeof x === 'string').slice(0, 50) : [];
  const row = {
    user_id: req.user.id,
    display_name: typeof profile.name === 'string' ? profile.name.trim().slice(0, 100) : req.user.name,
    age: profile.age ?? null, sex: profile.sex ?? null,
    height_cm: profile.heightCm ?? null, weight_kg: profile.weightKg ?? null,
    target_weight_kg: profile.targetWeightKg ?? null, activity: profile.activity ?? null,
    goal: profile.goal ?? null, diet: profile.diet ?? null, cuisine: profile.cuisine ?? null,
    budget: profile.budget ?? null,
    lifestyle: { cooking_time: profile.cooking_time || null, meals_per_day: profile.meals_per_day || null },
    medical_restrictions: validArray(profile.medical_conditions), updated_at: new Date().toISOString()
  };
  await db.upsert('profiles', [row], { accessToken: req.authToken, onConflict: 'user_id' });
  await db.upsert('dietary_preferences', [{
    user_id: req.user.id,
    allergies: validArray(profile.allergies),
    disliked_foods: validArray(profile.disliked),
    preferences: { cuisine: profile.cuisine || null, diet: profile.diet || null },
    updated_at: new Date().toISOString()
  }], { accessToken: req.authToken, onConflict: 'user_id' });
}

module.exports = { requireUserSession, getProfile, saveProfile };
