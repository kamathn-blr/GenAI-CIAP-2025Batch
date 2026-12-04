const { handler, storage, crypto } = require('../lib/core');
const db = require('../lib/db');
const { requireUserSession } = require('../lib/user-data');

module.exports = handler(['GET', 'POST', 'DELETE'], async (req, res) => {
  const email = req.user?.email;
  if (!email) return res.status(401).json({ error: 'unauthenticated' });
  const key = `shopping:${email}`;
  if (req.authMethod !== 'supabase_auth') {
    const lists = await storage.get(key) || [];
    if (req.method === 'GET') return res.status(200).json({ lists });
    if (req.method === 'DELETE') {
      const next = lists.filter(item => item.id !== req.query?.id);
      if (next.length === lists.length) return res.status(404).json({ error: 'not_found' });
      await storage.set(key, next); return res.status(200).json({ ok: true });
    }
    const items = req.body?.items;
    if (!Array.isArray(items) || items.length > 500 || items.some(item => typeof item !== 'string' || item.length > 300)) return res.status(400).json({ error: 'validation_error', message: 'items must be up to 500 strings.' });
    const entry = { id: crypto.randomUUID(), title: String(req.body.title || 'Shopping list').slice(0,100), items, created_at: new Date().toISOString() };
    await storage.set(key, [entry,...lists].slice(0,30)); return res.status(201).json(entry);
  }
  requireUserSession(req);
  if (req.method === 'GET') {
    const rows = await db.select('shopping_lists', { user_id: `eq.${req.user.id}`, select: '*', order: 'created_at.desc', limit: '30' }, req.authToken);
    return res.status(200).json({ lists: (rows || []).map(row => ({ id: row.id, title: row.title, items: row.items, created_at: row.created_at })) });
  }
  if (req.method === 'DELETE') {
    if (!req.query?.id) return res.status(400).json({ error: 'missing_id' });
    await db.remove('shopping_lists', { id: `eq.${req.query.id}`, user_id: `eq.${req.user.id}` }, req.authToken);
    return res.status(200).json({ ok: true });
  }
  const items = req.body?.items;
  if (!Array.isArray(items) || items.length > 500 || items.some(item => typeof item !== 'string' || item.length > 300)) return res.status(400).json({ error: 'validation_error', message: 'items must be up to 500 strings.' });
  const row = { user_id: req.user.id, title: String(req.body.title || 'Shopping list').slice(0, 100), items };
  const inserted = await db.insert('shopping_lists', [row], req.authToken);
  return res.status(201).json(inserted?.[0]);
});
