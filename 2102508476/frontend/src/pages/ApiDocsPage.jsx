import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Plus,
  Send,
  Shield,
  Trash2,
  Webhook,
  Activity,
} from 'lucide-react';
import { api, API_BASE } from '../services/api.js';
import { formatDate } from '../utils/formatters.js';

const ENDPOINTS = [
  {
    method: 'GET',
    path: '/api/health',
    auth: 'Public',
    summary: 'Check backend server status, SQLite connectivity, and Gemini API configuration.',
    requestExample: null,
    responseExample: `{
  "success": true,
  "status": "healthy",
  "checks": { "database": "ok", "geminiConfigured": true, "geminiModel": "gemini-2.5-flash" }
}`,
  },
  {
    method: 'POST',
    path: '/api/estimate',
    auth: 'Bearer API Key',
    summary: 'Generate a Gemini AI component & cost estimate, calculate backend totals, save, and trigger webhooks.',
    requestExample: `{
  "projectName": "Smart Home Automation",
  "projectDescription": "Wi-Fi relay switching with energy telemetry",
  "domain": "IoT",
  "complexity": "Intermediate",
  "budgetInr": 8500,
  "requirements": "ESP32, 4-channel relay, PZEM-004T sensor",
  "expectedFeatures": "Remote switching, live wattage monitoring",
  "saveProject": true
}`,
    responseExample: `{
  "success": true,
  "data": {
    "id": "proj_a1b2c3d4e5f6",
    "projectName": "Smart Home Automation",
    "totalCostInr": 3420,
    "estimate": { "components": [...], "costSummary": {...}, "budgetComparison": {...} }
  }
}`,
  },
  {
    method: 'GET',
    path: '/api/estimate/:id',
    auth: 'Bearer API Key',
    summary: 'Retrieve a previously generated estimate by ID.',
    requestExample: null,
    responseExample: `{
  "success": true,
  "data": { "id": "proj_a1b2c3d4e5f6", "totalCostInr": 3420, "estimate": { ... } }
}`,
  },
  {
    method: 'GET',
    path: '/api/projects',
    auth: 'Bearer API Key',
    summary: 'List all saved projects. Supports ?domain=, ?complexity=, and ?search= query filters.',
    requestExample: null,
    responseExample: `{ "success": true, "count": 2, "data": [ ... ] }`,
  },
  {
    method: 'POST',
    path: '/api/projects',
    auth: 'Bearer API Key',
    summary: 'Save a project and recalculate component & budget totals on the backend.',
    requestExample: `{
  "projectName": "Line Follower Robot",
  "projectDescription": "Autonomous PID line follower",
  "domain": "Robotics",
  "complexity": "Beginner",
  "budgetInr": 3500,
  "estimate": { "components": [ ... ], "contingencyPercentage": 10 }
}`,
    responseExample: `{ "success": true, "data": { "id": "proj_...", "totalCostInr": 2150 } }`,
  },
  {
    method: 'PUT',
    path: '/api/projects/:id',
    auth: 'Bearer API Key',
    summary: 'Update project metadata, component quantities, or prices and recalculate totals.',
    requestExample: `{ "budgetInr": 5000 }`,
    responseExample: `{ "success": true, "data": { "id": "proj_...", "budgetInr": 5000 } }`,
  },
  {
    method: 'DELETE',
    path: '/api/projects/:id',
    auth: 'Bearer API Key',
    summary: 'Delete a saved project permanently.',
    requestExample: null,
    responseExample: `{ "success": true, "message": "Project deleted successfully" }`,
  },
  {
    method: 'POST',
    path: '/api/ai/chat',
    auth: 'Bearer API Key',
    summary: 'Ask the Gemini Engineering Assistant a question grounded in a project.',
    requestExample: `{
  "projectId": "proj_a1b2c3d4e5f6",
  "question": "Can I complete this project within ₹3,000?"
}`,
    responseExample: `{
  "success": true,
  "data": { "answer": "Yes! By replacing...", "projectId": "proj_a1b2c3d4e5f6" }
}`,
  },
];

function MethodBadge({ method }) {
  const styles = {
    GET: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    POST: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300',
    PUT: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
    DELETE: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
  };
  return (
    <span
      className={`rounded-md px-2 py-0.5 font-mono text-xs font-bold ${
        styles[method] || 'bg-zinc-100 text-zinc-700'
      }`}
    >
      {method}
    </span>
  );
}

export default function ApiDocsPage() {
  const [keys, setKeys] = useState([]);
  const [newKeyName, setNewKeyName] = useState('');
  const [createdKey, setCreatedKey] = useState(null);
  const [copied, setCopied] = useState(false);

  const [webhooks, setWebhooks] = useState([]);
  const [webhookLogs, setWebhookLogs] = useState([]);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [webhookResult, setWebhookResult] = useState(null);
  const [error, setError] = useState('');

  async function loadDevResources() {
    try {
      const [kRes, wRes, lRes] = await Promise.all([
        api.getApiKeys(),
        api.getWebhooks(),
        api.getWebhookLogs(20),
      ]);
      setKeys(kRes.data || []);
      setWebhooks(wRes.data || []);
      setWebhookLogs(lRes.data || []);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadDevResources();
  }, []);

  async function handleCreateKey(e) {
    e.preventDefault();
    if (!newKeyName.trim()) return;
    setError('');
    try {
      const res = await api.createApiKey(newKeyName.trim());
      setCreatedKey(res.data);
      setNewKeyName('');
      loadDevResources();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleRevokeKey(id) {
    await api.revokeApiKey(id);
    loadDevResources();
  }

  async function handleRegisterWebhook(e) {
    e.preventDefault();
    if (!webhookUrl.trim()) return;
    setError('');
    try {
      await api.registerWebhook({
        url: webhookUrl.trim(),
        events: ['estimate.completed'],
        secret: webhookSecret.trim(),
      });
      setWebhookUrl('');
      setWebhookSecret('');
      loadDevResources();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleTestWebhook(webhookId) {
    setWebhookResult(null);
    setError('');
    try {
      const res = await api.testWebhook({ webhookId });
      setWebhookResult(res.data);
      loadDevResources();
    } catch (err) {
      setError(err.message);
      loadDevResources();
    }
  }

  async function handleDeleteWebhook(id) {
    await api.deleteWebhook(id);
    loadDevResources();
  }

  function copyText(text) {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-10 sm:px-6 lg:px-8">
      {/* Overview */}
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
          <Shield className="h-3.5 w-3.5" /> Developer REST API v1
        </span>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          API Documentation, Keys &amp; Webhooks
        </h1>
        <p className="mt-2 max-w-3xl text-sm text-zinc-600 dark:text-zinc-400">
          Connect external applications, CI scripts, or IoT dashboards to the Engineering
          Project Cost Estimator using Bearer API key authentication and real-time webhook
          notifications.
        </p>
        <div className="mt-4 inline-flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-2 font-mono text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
          <span className="text-zinc-400">BASE URL:</span>
          <span>
            {API_BASE.startsWith('http')
              ? API_BASE
              : `${window.location.origin}${API_BASE}`}
          </span>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Authentication & Live API Key Manager */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70">
        <div className="flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            Authentication &amp; API Keys
          </h2>
        </div>
        <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
          All external API requests must include a valid Bearer API key in the{' '}
          <code>Authorization</code> header. Requests missing or using an invalid key are
          rejected with <code>401 Unauthorized</code>.
        </p>

        <pre className="mt-4 overflow-x-auto rounded-xl bg-zinc-950 p-4 font-mono text-xs text-zinc-100">
{`curl -X POST http://localhost:5001/api/estimate \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"projectName":"Smart Dustbin","projectDescription":"Ultrasonic lid opener","domain":"Robotics","complexity":"Beginner","budgetInr":2500,"requirements":"Arduino Nano, HC-SR04, SG90","expectedFeatures":"Auto lid open"}'`}
        </pre>

        {/* Generate API Key */}
        <form onSubmit={handleCreateKey} className="mt-6 flex flex-wrap gap-2">
          <input
            type="text"
            value={newKeyName}
            onChange={(e) => setNewKeyName(e.target.value)}
            placeholder="Key label (e.g., College Demo Script)"
            className="min-w-[240px] flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            <Plus className="h-4 w-4" />
            Generate API Key
          </button>
        </form>

        {createdKey && (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-500/30 dark:bg-emerald-500/10">
            <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-200">
              New API Key Created — Copy it now; it is hashed on the server and won’t be
              shown again:
            </p>
            <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 font-mono text-xs text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
              <span className="truncate">{createdKey.apiKey}</span>
              <button
                type="button"
                onClick={() => copyText(createdKey.apiKey)}
                className="inline-flex shrink-0 items-center gap-1 rounded-md bg-zinc-100 px-2.5 py-1 text-xs font-medium dark:bg-zinc-800"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        )}

        {keys.length > 0 && (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800">
                <tr>
                  <th className="py-2">Name</th>
                  <th className="py-2">Prefix</th>
                  <th className="py-2">Status</th>
                  <th className="py-2">Created</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {keys.map((k) => (
                  <tr key={k.id}>
                    <td className="py-2.5 font-medium">{k.name}</td>
                    <td className="py-2.5 font-mono text-zinc-500">{k.keyPrefix}</td>
                    <td className="py-2.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          k.revoked
                            ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                            : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                        }`}
                      >
                        {k.revoked ? 'Revoked' : 'Active'}
                      </span>
                    </td>
                    <td className="py-2.5 text-zinc-500">{formatDate(k.createdAt)}</td>
                    <td className="py-2.5 text-right">
                      {!k.revoked && (
                        <button
                          type="button"
                          onClick={() => handleRevokeKey(k.id)}
                          className="text-rose-600 hover:underline"
                        >
                          Revoke
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Endpoints Reference */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-50">
          REST API Endpoints
        </h2>
        <div className="space-y-4">
          {ENDPOINTS.map((ep) => (
            <div
              key={`${ep.method}-${ep.path}`}
              className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <MethodBadge method={ep.method} />
                  <code className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {ep.path}
                  </code>
                </div>
                <span className="rounded-full border border-zinc-200 px-2.5 py-0.5 text-[11px] font-medium text-zinc-500 dark:border-zinc-700">
                  Auth: {ep.auth}
                </span>
              </div>
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">{ep.summary}</p>
              <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
                {ep.requestExample && (
                  <div>
                    <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      Request JSON
                    </p>
                    <pre className="overflow-x-auto rounded-xl bg-zinc-950 p-3 font-mono text-xs text-zinc-200">
                      {ep.requestExample}
                    </pre>
                  </div>
                )}
                <div className={ep.requestExample ? '' : 'lg:col-span-2'}>
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    Response JSON
                  </p>
                  <pre className="overflow-x-auto rounded-xl bg-zinc-950 p-3 font-mono text-xs text-emerald-300">
                    {ep.responseExample}
                  </pre>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Webhooks Documentation & Live Tester */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70">
        <div className="flex items-center gap-2">
          <Webhook className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            Webhook System &amp; Live Event Tester
          </h2>
        </div>
        <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
          Register webhook URLs via <code>POST /api/webhooks/register</code> to receive{' '}
          <code>estimate.completed</code> payloads with automatic timeouts, exponential
          retries, optional HMAC-SHA256 signatures (<code>X-Webhook-Signature</code>), and
          delivery logs.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div>
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Webhook Endpoints
            </p>
            <div className="space-y-1.5 rounded-xl bg-zinc-950 p-4 font-mono text-xs text-zinc-200">
              <div>POST /api/webhooks/register</div>
              <div>POST /api/webhooks/test</div>
              <div>POST /api/webhooks/estimate-completed</div>
              <div>GET  /api/webhooks/logs</div>
            </div>
          </div>
          <div>
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Sample Event Payload
            </p>
            <pre className="overflow-x-auto rounded-xl bg-zinc-950 p-4 font-mono text-xs text-indigo-300">
{`{
  "event": "estimate.completed",
  "projectName": "Smart Home Automation",
  "estimatedCost": 8500,
  "currency": "INR",
  "status": "completed"
}`}
            </pre>
          </div>
        </div>

        {/* Register Webhook Form */}
        <form onSubmit={handleRegisterWebhook} className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input
            type="url"
            required
            value={webhookUrl}
            onChange={(e) => setWebhookUrl(e.target.value)}
            placeholder="https://webhook.site/your-id"
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm sm:col-span-2 dark:border-zinc-700 dark:bg-zinc-950"
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={webhookSecret}
              onChange={(e) => setWebhookSecret(e.target.value)}
              placeholder="Optional signing secret"
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
            />
            <button
              type="submit"
              className="shrink-0 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              Register
            </button>
          </div>
        </form>

        {webhookResult && (
          <div className="mt-4 rounded-xl border border-zinc-200 bg-zinc-50 p-3 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950">
            Test delivery: <strong>{webhookResult.status}</strong> (HTTP{' '}
            {webhookResult.httpStatus ?? 'N/A'}, {webhookResult.attempts} attempt(s),{' '}
            {webhookResult.durationMs}ms)
          </div>
        )}

        {/* Registered Webhooks */}
        {webhooks.length > 0 && (
          <div className="mt-5 space-y-2">
            {webhooks.map((wh) => (
              <div
                key={wh.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 px-4 py-2.5 text-xs dark:border-zinc-800"
              >
                <div className="truncate font-mono font-medium">{wh.url}</div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleTestWebhook(wh.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 font-medium text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-300"
                  >
                    <Send className="h-3 w-3" /> Send Test
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteWebhook(wh.id)}
                    className="rounded-lg p-1 text-zinc-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Webhook Delivery Logs */}
        <div className="mt-6">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-500">
            <Activity className="h-3.5 w-3.5" /> Recent Webhook Delivery Logs
          </div>
          {webhookLogs.length === 0 ? (
            <p className="text-xs text-zinc-500">No webhook deliveries logged yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800">
                  <tr>
                    <th className="py-2">Event</th>
                    <th className="py-2">Target URL</th>
                    <th className="py-2">Status</th>
                    <th className="py-2">HTTP</th>
                    <th className="py-2">Attempts</th>
                    <th className="py-2">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {webhookLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2 font-mono">{log.event}</td>
                      <td className="max-w-xs truncate py-2 font-mono text-zinc-500">
                        {log.targetUrl}
                      </td>
                      <td className="py-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            log.status === 'delivered'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                              : 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                          }`}
                        >
                          {log.status}
                        </span>
                      </td>
                      <td className="py-2 font-mono">{log.httpStatus ?? '—'}</td>
                      <td className="py-2 font-mono">{log.attempts}</td>
                      <td className="py-2 text-zinc-500">{formatDate(log.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Error Responses Reference */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70">
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
          Standard Error Responses
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['400 Bad Request', 'VALIDATION_ERROR / INVALID_JSON'],
            ['401 Unauthorized', 'MISSING_API_KEY / INVALID_API_KEY'],
            ['404 Not Found', 'PROJECT_NOT_FOUND / ESTIMATE_NOT_FOUND'],
            ['429 / 503', 'RATE_LIMIT_EXCEEDED / GEMINI_NOT_CONFIGURED'],
          ].map(([code, desc]) => (
            <div
              key={code}
              className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950/60"
            >
              <div className="font-mono text-xs font-bold text-rose-600 dark:text-rose-400">
                {code}
              </div>
              <div className="mt-1 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                {desc}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
