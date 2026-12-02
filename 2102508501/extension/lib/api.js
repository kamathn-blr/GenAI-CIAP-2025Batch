const DEFAULT_BASE = 'https://url-phishing-2.vercel.app';

export async function getSettings() {
  const saved = await chrome.storage.local.get(['apiBase', 'apiKey']);
  return { apiBase: (saved.apiBase || DEFAULT_BASE).replace(/\/$/, ''), apiKey: saved.apiKey || '' };
}
export async function getCached(key) {
  const item = (await chrome.storage.session.get(key))[key];
  return item && Date.now() - item.at < 600000 ? item.value : null;
}
export async function setCached(key, value) { await chrome.storage.session.set({ [key]: { at: Date.now(), value } }); }
function error(message, code) { const err = new Error(message); err.code = code; return err; }
export async function analyze(input, type) {
  input = String(input || '').trim().slice(0, 5000);
  if (!input) throw error('Enter a URL or message first.', 'INPUT');
  const cacheKey = `${type}:${input}`, cached = await getCached(cacheKey);
  if (cached) return cached;
  const { apiBase, apiKey } = await getSettings();
  if (!apiKey) throw error('Add your API key in the extension settings.', 'NO_KEY');
  try {
    const response = await fetch(`${apiBase}/api/analyze`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey }, body: JSON.stringify({ input, type }), signal: AbortSignal.timeout(30000) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401) throw error('Invalid or missing API key. Open the extension settings.', '401');
      if (response.status === 429) throw error(`Rate limit reached. Try again in ${data.retry_after_seconds || 60} seconds.`, '429');
      if (response.status === 400) throw error(data.error || 'Invalid request.', '400');
      if (response.status === 502) throw error('The analysis service is busy. Try again shortly.', '502');
      throw error(data.error || 'Could not reach the PhishGuard server.', String(response.status));
    }
    await setCached(cacheKey, data); return data;
  } catch (err) { if (err.code) throw err; throw error('Could not reach the PhishGuard server.', 'NETWORK'); }
}
export function verdictMeta(verdict) {
  return { phishing: { label: 'PHISHING', color: '#c52626', bg: '#fdecec', badge: '!' }, suspicious: { label: 'SUSPICIOUS', color: '#b56700', bg: '#fff4e0', badge: '?' }, safe: { label: 'SAFE', color: '#16803c', bg: '#e6f6ec', badge: 'OK' } }[verdict] || { label: 'SUSPICIOUS', color: '#b56700', bg: '#fff4e0', badge: '?' };
}
