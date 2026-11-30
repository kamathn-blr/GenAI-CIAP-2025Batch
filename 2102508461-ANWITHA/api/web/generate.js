// POST /api/web/generate - used only by this website, so visitors need no API key.
// Other applications must use /api/v1/generate with an API key.
import { ApiError, endpoint, json, readJson } from '../../lib/http.js';
import { createFlowchart } from '../../lib/generate.js';

const LIMIT = 5; // requests per visitor per minute, to protect the Gemini quota
const visits = new Map(); // kept in memory, so it resets when the server restarts

function checkWebsite(request) {
  let originHost = '';
  try {
    originHost = new URL(request.headers.get('origin')).host;
  } catch {
    // no usable Origin header
  }
  if (!originHost || originHost !== request.headers.get('host')) {
    throw new ApiError(403, 'website_only', 'Use /api/v1/generate with an API key.');
  }
}

function checkLimit(request) {
  const ip = request.headers.get('x-real-ip') || 'local';
  const now = Date.now();
  const recent = (visits.get(ip) || []).filter((time) => now - time < 60_000);
  if (recent.length >= LIMIT) {
    throw new ApiError(429, 'too_many_requests', 'Too many requests. Wait a minute and try again.');
  }
  visits.set(ip, [...recent, now]);
}

export default endpoint('POST', async (request) => {
  checkWebsite(request);
  checkLimit(request);
  const body = await readJson(request);
  return json(200, await createFlowchart(body.logic, 'website', process.env.WEBHOOK_URL, body.output));
});
