// GET /api/v1/health - is the service running? (no key needed)
import { endpoint, json } from '../../lib/http.js';

export default endpoint('GET', async () =>
  json(200, { success: true, status: 'ok', time: new Date().toISOString() }),
);
