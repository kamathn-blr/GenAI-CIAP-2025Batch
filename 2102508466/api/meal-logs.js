const { handler, storage, crypto } = require('../lib/core');
const db = require('../lib/db');
const { requireUserSession } = require('../lib/user-data');

module.exports = handler(['GET', 'POST', 'DELETE'], async (req, res) => {
  const email = req.user?.email;
  if (!email) return res.status(401).json({ error: 'unauthenticated' });
  const key = `meals:${email}`;
  if (req.authMethod !== 'supabase_auth') {
    const logs = await storage.get(key) || [];
    if (req.method === 'GET') return res.status(200).json({ logs });
    if (req.method === 'DELETE') {
      const next = logs.filter(log => log.id !== req.query?.id);
      if (next.length === logs.length) return res.status(404).json({ error: 'not_found' });
      await storage.set(key, next); return res.status(200).json({ ok: true });
    }
    const { date, meal, completed = true } = req.body || {};
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !meal || typeof meal !== 'object' || typeof completed !== 'boolean') return res.status(400).json({ error: 'validation_error', message: 'date, meal, and completed are required.' });
    const entry = { id: crypto.randomUUID(), date, meal, completed, updated_at: new Date().toISOString() };
    await storage.set(key, [entry, ...logs].slice(0, 1000)); return res.status(201).json({ entry });
  }
  requireUserSession(req);
  if (req.method === 'GET') {
    const rows = await db.select('meal_logs', { user_id: `eq.${req.user.id}`, select: '*', order: 'logged_date.desc', limit: '1000' }, req.authToken);
    return res.status(200).json({ logs: (rows || []).map(row => ({ id: row.id, date: row.logged_date, meal: row.meal, completed: row.completed, created_at: row.created_at })) });
  }
  if (req.method === 'DELETE') {
    if (!req.query?.id) return res.status(400).json({ error: 'missing_id' });
    await db.remove('meal_logs', { id: `eq.${req.query.id}`, user_id: `eq.${req.user.id}` }, req.authToken);
    return res.status(200).json({ ok: true });
  }
  const { date, meal, completed = true } = req.body || {};
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !meal || typeof meal !== 'object' || typeof completed !== 'boolean') return res.status(400).json({ error: 'validation_error', message: 'date, meal, and completed are required.' });
  const rows = await db.insert('meal_logs', [{ user_id: req.user.id, logged_date: date, meal, completed }], req.authToken);
  return res.status(201).json({ entry: { id: rows?.[0]?.id, date, meal, completed } });
});
