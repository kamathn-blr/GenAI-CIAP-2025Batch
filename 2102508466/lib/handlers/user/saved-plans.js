const { handler, storage, crypto } = require('../../core');
const db = require('../../db');
const { requireUserSession } = require('../../user-data');

module.exports = handler(['GET', 'POST', 'DELETE'], async (req, res) => {
  const key = `plans:${req.user.email}`;
  if (req.authMethod !== 'supabase_auth') {
    const plans = await storage.get(key) || [];
    if (req.method === 'GET') return res.status(200).json({ plans });
    if (req.method === 'DELETE') {
      const filtered = plans.filter(p => p.id !== req.query?.id);
      if (filtered.length === plans.length) return res.status(404).json({ error: 'not_found' });
      await storage.set(key, filtered); return res.status(200).json({ ok: true, remaining: filtered.length });
    }
    const data = req.body || {};
    if (!data.plan) return res.status(400).json({ error: 'validation_error', message: 'Plan payload is required.' });
    const entry = { id: crypto.randomUUID(), created_at: new Date().toISOString(), targets: data.targets, plan: data.plan, profile: data.profile || data.requestPayload?.profile, requestPayload: data.requestPayload, warnings: data.warnings || [] };
    await storage.set(key, [entry, ...plans].slice(0,20)); return res.status(201).json(entry);
  }
  requireUserSession(req);
  const userId = req.user.id;
  if (req.method === 'GET') {
    const rows = await db.select('meal_plans', { user_id: `eq.${userId}`, select: '*', order: 'created_at.desc', limit: '20' }, req.authToken);
    return res.status(200).json({ plans: (rows || []).map(row => ({ id: row.id, created_at: row.created_at, targets: row.targets, plan: row.plan, profile: row.profile, requestPayload: row.request_payload, warnings: row.warnings })) });
  }
  if (req.method === 'DELETE') {
    if (!req.query?.id) return res.status(400).json({ error: 'missing_id' });
    await db.remove('meal_plans', { id: `eq.${req.query.id}`, user_id: `eq.${userId}` }, req.authToken);
    return res.status(200).json({ ok: true });
  }
  const planData = req.body || {};
  if (!planData.plan || typeof planData.plan !== 'object') return res.status(400).json({ error: 'validation_error', message: 'Plan payload is required.' });
  const row = { id: crypto.randomUUID(), user_id: userId, title: `${planData.plan.days?.length || 1}-day meal plan`, plan: planData.plan, targets: planData.targets || {}, warnings: planData.warnings || [], source_model: planData.model || null, profile: planData.requestPayload?.profile || planData.profile || null, request_payload: planData.requestPayload || null };
  const inserted = await db.insert('meal_plans', [row], req.authToken);
  const older = await db.select('meal_plans', { user_id: `eq.${userId}`, select: 'id', order: 'created_at.desc', offset: '20' }, req.authToken);
  if (older?.length) await db.remove('meal_plans', { id: `in.(${older.map(x => x.id).join(',')})`, user_id: `eq.${userId}` }, req.authToken);
  return res.status(201).json({ ...row, ...(inserted?.[0] || {}) });
});
