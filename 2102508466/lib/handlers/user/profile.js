const { handler, storage } = require('../../core');
const { getProfile, saveProfile } = require('../../user-data');

module.exports = handler(['GET', 'POST'], async (req, res) => {
  if (req.authMethod !== 'supabase_auth') {
    const key = `profile:${req.user.email}`;
    if (req.method === 'GET') return res.status(200).json({ profile: await storage.get(key) });
    await storage.set(key, { ...(req.body || {}), updated_at: new Date().toISOString() });
    return res.status(200).json({ ok: true, message: 'Profile saved.' });
  }
  if (req.method === 'GET') return res.status(200).json({ profile: await getProfile(req) });
  await saveProfile(req, req.body || {});
  return res.status(200).json({ ok: true, message: 'Profile saved in Supabase.' });
});
