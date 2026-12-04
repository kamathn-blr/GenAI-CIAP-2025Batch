const { handler, storage, dispatch } = require('../../lib/core');
const db = require('../../lib/db');
const { requireUserSession } = require('../../lib/user-data');

module.exports = handler(['GET', 'POST', 'DELETE'], async (req, res) => {
  if (req.authMethod !== 'supabase_auth') {
    const key = `progress:${req.user.email}`;
    const entries = await storage.get(key) || [];
    if (req.method === 'GET') return res.status(200).json({ entries: entries.sort((a,b) => b.date.localeCompare(a.date)) });
    if (req.method === 'DELETE') {
      const date = req.query?.date;
      if (!date) return res.status(400).json({ error: 'missing_date', message: '?date=YYYY-MM-DD required' });
      const next = entries.filter(entry => entry.date !== date);
      if (next.length === entries.length) return res.status(404).json({ error: 'not_found' });
      await storage.set(key, next); return res.status(200).json({ ok: true, remaining: next.length });
    }
    const { date, weightKg, waterMl, notes, mood } = req.body || {};
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ error: 'validation_error', message: 'date must be YYYY-MM-DD' });
    if (weightKg !== undefined && (typeof weightKg !== 'number' || weightKg < 20 || weightKg > 300)) return res.status(400).json({ error: 'validation_error', message: 'weightKg must be a number between 20-300' });
    if (waterMl !== undefined && (typeof waterMl !== 'number' || waterMl < 0 || waterMl > 10000)) return res.status(400).json({ error: 'validation_error', message: 'waterMl must be a number between 0-10000' });
    const entry = { date, ...(weightKg !== undefined && { weightKg }), ...(waterMl !== undefined && { waterMl }), ...(notes !== undefined && { notes: String(notes).slice(0,300) }), ...(mood !== undefined && { mood }), updated_at: new Date().toISOString() };
    const index = entries.findIndex(item => item.date === date);
    if (index >= 0) entries[index] = { ...entries[index], ...entry }; else entries.unshift(entry);
    await storage.set(key, entries.slice(0,365));
    const webhook_deliveries = await dispatch('progress.logged', { entry }, [], req.user, null).catch(() => []);
    return res.status(201).json({ entry, total: Math.min(entries.length,365), webhook_deliveries });
  }
  requireUserSession(req);
  const userId = req.user.id;
  if (req.method === 'GET') {
    const rows = await db.select('progress_logs', { user_id: `eq.${userId}`, select: '*', order: 'logged_date.desc', limit: '365' }, req.authToken);
    return res.status(200).json({ entries: (rows || []).map(row => ({ date: row.logged_date, ...(row.weight_kg != null && { weightKg: Number(row.weight_kg) }), ...(row.water_ml != null && { waterMl: row.water_ml }), ...(row.notes && { notes: row.notes }), ...(row.mood && { mood: row.mood }), updated_at: row.updated_at })) });
  }
  if (req.method === 'DELETE') {
    const date = req.query?.date;
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ error: 'missing_date', message: '?date=YYYY-MM-DD required' });
    await db.remove('progress_logs', { user_id: `eq.${userId}`, logged_date: `eq.${date}` }, req.authToken);
    return res.status(200).json({ ok: true });
  }
  const { date, weightKg, waterMl, notes, mood } = req.body || {};
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ error: 'validation_error', message: 'date must be YYYY-MM-DD' });
  if (weightKg !== undefined && (typeof weightKg !== 'number' || weightKg < 20 || weightKg > 300)) return res.status(400).json({ error: 'validation_error', message: 'weightKg must be a number between 20-300' });
  if (waterMl !== undefined && (typeof waterMl !== 'number' || waterMl < 0 || waterMl > 10000)) return res.status(400).json({ error: 'validation_error', message: 'waterMl must be a number between 0-10000' });
  const row = { user_id: userId, logged_date: date, ...(weightKg !== undefined && { weight_kg: weightKg }), ...(waterMl !== undefined && { water_ml: waterMl }), ...(notes !== undefined && { notes: String(notes).slice(0, 300) }), ...(mood !== undefined && { mood: String(mood).slice(0, 40) }), updated_at: new Date().toISOString() };
  const saved = await db.upsert('progress_logs', [row], { accessToken: req.authToken, onConflict: 'user_id,logged_date' });
  const entry = { date, ...(weightKg !== undefined && { weightKg }), ...(waterMl !== undefined && { waterMl }), ...(notes !== undefined && { notes: row.notes }), updated_at: row.updated_at };
  const webhook_deliveries = await dispatch('progress.logged', { entry }, [], req.user, req.authToken).catch(() => []);
  return res.status(201).json({ entry: saved?.[0] ? entry : entry, webhook_deliveries });
});
