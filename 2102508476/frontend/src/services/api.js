const rawBase = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
export const API_BASE = rawBase || '/api';

let sessionToken = null;
let sessionPromise = null;

export async function ensureSession() {
  if (sessionToken) return sessionToken;
  if (sessionPromise) return sessionPromise;

  sessionPromise = fetch(`${API_BASE}/session`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
  })
    .then(async (res) => {
      const json = await res.json().catch(() => ({}));
      if (res.ok && json?.data?.sessionToken) {
        sessionToken = json.data.sessionToken;
      }
      return sessionToken;
    })
    .finally(() => {
      sessionPromise = null;
    });

  return sessionPromise;
}

async function request(path, options = {}) {
  if (!options.skipAuth) {
    await ensureSession();
  }

  const headers = {
    'Content-Type': 'application/json',
    ...(sessionToken && !options.skipAuth ? { 'X-Session-Token': sessionToken } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers,
  });

  const payload = await response.json().catch(() => ({
    success: false,
    error: { code: 'PARSE_ERROR', message: 'Invalid response from server' },
  }));

  if (!response.ok) {
    // Retry once if session expired
    if (response.status === 401 && !options._retried && !options.skipAuth) {
      sessionToken = null;
      await ensureSession();
      return request(path, { ...options, _retried: true });
    }
    const err = new Error(payload?.error?.message || `Request failed (${response.status})`);
    err.status = response.status;
    err.code = payload?.error?.code;
    err.details = payload?.error?.details;
    throw err;
  }

  return payload;
}

export const api = {
  checkHealth: () => request('/health', { skipAuth: true }),
  getCatalogue: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/catalogue${qs ? `?${qs}` : ''}`, { skipAuth: true });
  },

  generateEstimate: (data) =>
    request('/estimate', { method: 'POST', body: JSON.stringify(data) }),
  getEstimate: (id) => request(`/estimate/${id}`),

  getProjects: (params = {}) => {
    const qs = new URLSearchParams(
      Object.fromEntries(Object.entries(params).filter(([, v]) => v && v !== 'All'))
    ).toString();
    return request(`/projects${qs ? `?${qs}` : ''}`);
  },
  getProject: (id) => request(`/projects/${id}`),
  saveProject: (data) =>
    request('/projects', { method: 'POST', body: JSON.stringify(data) }),
  updateProject: (id, data) =>
    request(`/projects/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteProject: (id) => request(`/projects/${id}`, { method: 'DELETE' }),

  askAssistant: (data) =>
    request('/ai/chat', { method: 'POST', body: JSON.stringify(data) }),

  getApiKeys: () => request('/keys'),
  createApiKey: (name) =>
    request('/keys', { method: 'POST', body: JSON.stringify({ name }) }),
  revokeApiKey: (id) => request(`/keys/${id}`, { method: 'DELETE' }),

  getWebhooks: () => request('/webhooks'),
  registerWebhook: (data) =>
    request('/webhooks/register', { method: 'POST', body: JSON.stringify(data) }),
  deleteWebhook: (id) => request(`/webhooks/${id}`, { method: 'DELETE' }),
  getWebhookLogs: (limit = 30) => request(`/webhooks/logs?limit=${limit}`),
  testWebhook: (data) =>
    request('/webhooks/test', { method: 'POST', body: JSON.stringify(data) }),
};
