const { handler, storage } = require('../../core');
const db = require('../../db');

module.exports = handler(['GET'], async (req, res) => {
  if (req.authMethod !== 'supabase_auth') return res.status(200).json({ user: req.user, profile: await storage.get(`profile:${req.user.email}`) });
  const rows = await db.select('profiles', { user_id: `eq.${req.user.id}`, select: '*', limit: '1' }, req.authToken);
  const preferences = await db.select('dietary_preferences', { user_id: `eq.${req.user.id}`, select: '*', limit: '1' }, req.authToken);
  const profile = rows?.[0] || null;
  const dietary = preferences?.[0];
  if (profile && dietary) Object.assign(profile, { allergies: dietary.allergies || [], disliked: dietary.disliked_foods || [], ...(dietary.preferences || {}) });
  if (profile) Object.assign(profile, { name: profile.display_name, heightCm: profile.height_cm, weightKg: profile.weight_kg, targetWeightKg: profile.target_weight_kg, medical_conditions: profile.medical_restrictions || [] });
  return res.status(200).json({ user: req.user, profile });
});
