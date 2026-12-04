const { handler, hooks, isAllowedWebhookUrl, crypto } = require('../../lib/core');
const db = require('../../lib/db');

module.exports = handler(['GET', 'POST', 'DELETE'], async (req, res) => {
  if (req.authMethod !== 'supabase_auth') {
    const owner = req.user?.email;
    if (!owner) return res.status(401).json({ error: 'unauthenticated' });
    if (req.method === 'GET') return res.status(200).json({ webhooks: await hooks.values(owner) });
    if (req.method === 'DELETE') return await hooks.delete(req.query?.id, owner) ? res.status(204).end() : res.status(404).json({ error: 'not_found' });
    const { url, events = ['meal_plan.created'] } = req.body || {};
    if (!isAllowedWebhookUrl(url)) return res.status(400).json({ error: 'validation_error', message: 'url must be a valid HTTPS URL.' });
    if (!Array.isArray(events) || events.length === 0 || events.some(event => !['meal_plan.created','meal_plan.updated','progress.logged'].includes(event))) return res.status(400).json({ error: 'validation_error', message: 'events must contain supported event names.' });
    const hook = { id: crypto.randomUUID(), url, events, created_at: new Date().toISOString() };
    await hooks.set(hook.id, hook, owner);
    return res.status(201).json(hook);
  }

  if (req.method === 'GET') {
    const rows = await db.select('webhook_configurations', { user_id: `eq.${req.user.id}`, select: 'id,destination,events,active,created_at', order: 'created_at.desc' }, req.authToken);
    return res.status(200).json({ webhooks: (rows || []).map(row => ({ id: row.id, url: row.destination, events: row.events, active: row.active, created_at: row.created_at })) });
  }
  if (req.method === 'DELETE') {
    if (!req.query?.id) return res.status(400).json({ error: 'missing_id' });
    await db.remove('webhook_configurations', { id: `eq.${req.query.id}`, user_id: `eq.${req.user.id}` }, req.authToken);
    return res.status(204).end();
  }
  const { url, events = ['meal_plan.created'] } = req.body || {};
  if (!isAllowedWebhookUrl(url)) return res.status(400).json({ error: 'validation_error', message: 'url must be a valid HTTPS URL.' });
  if (!Array.isArray(events) || events.length === 0 || events.some(event => !['meal_plan.created','meal_plan.updated','progress.logged'].includes(event))) return res.status(400).json({ error: 'validation_error', message: 'events must contain supported event names.' });
  if (!process.env.WEBHOOK_SECRET) return res.status(503).json({ error: 'service_not_configured', message: 'WEBHOOK_SECRET is required to register webhooks.' });
  const signing_secret_hash = crypto.createHash('sha256').update(process.env.WEBHOOK_SECRET).digest('hex');
  const inserted = await db.insert('webhook_configurations', [{ user_id: req.user.id, destination: url, events, signing_secret_hash }], req.authToken);
  const row = inserted?.[0];
  return res.status(201).json({ id: row.id, url: row.destination, events: row.events, active: row.active, created_at: row.created_at });
});
