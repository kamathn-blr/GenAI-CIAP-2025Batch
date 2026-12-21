import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { formatErrorMessage } from '../utils/errorHelper';
import {
  Key,
  Webhook,
  BookOpen,
  Plus,
  Trash2,
  Copy,
  Check,
  Send,
  ExternalLink,
  Shield,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Code2,
  RefreshCw,
  Activity,
} from 'lucide-react';
import toast from 'react-hot-toast';

export const DeveloperPortalPage = () => {
  const [activeTab, setActiveTab] = useState('keys'); // 'keys' | 'webhooks' | 'docs'

  // 1. API Keys State
  const [apiKeys, setApiKeys] = useState([]);
  const [loadingKeys, setLoadingKeys] = useState(true);
  const [isKeyModalOpen, setIsKeyModalOpen] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyScopes, setNewKeyScopes] = useState('read,write');
  const [newKeyExpires, setNewKeyExpires] = useState('90');
  const [creatingKey, setCreatingKey] = useState(false);
  const [generatedKeyData, setGeneratedKeyData] = useState(null); // One-time revealed key

  // 2. Webhooks State
  const [webhooks, setWebhooks] = useState([]);
  const [loadingWebhooks, setLoadingWebhooks] = useState(true);
  const [isWebhookModalOpen, setIsWebhookModalOpen] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [webhookDesc, setWebhookDesc] = useState('');
  const [webhookEvents, setWebhookEvents] = useState(['resource.created', 'discussion.created', 'session.scheduled']);
  const [creatingWebhook, setCreatingWebhook] = useState(false);
  const [testingWebhookId, setTestingWebhookId] = useState(null);

  // Delivery log modal
  const [selectedWebhookDeliveries, setSelectedWebhookDeliveries] = useState(null);
  const [deliveriesList, setDeliveriesList] = useState([]);
  const [loadingDeliveries, setLoadingDeliveries] = useState(false);

  // Copy helper
  const [copiedText, setCopiedText] = useState(null);
  const handleCopy = (text, label = 'Copied to clipboard!') => {
    navigator.clipboard.writeText(text);
    setCopiedText(text);
    toast.success(label);
    setTimeout(() => setCopiedText(null), 2500);
  };

  // Fetch API Keys
  const fetchApiKeys = async () => {
    try {
      setLoadingKeys(true);
      const { data } = await api.get('/api-keys');
      if (data.success) {
        setApiKeys(data.apiKeys || []);
      }
    } catch (err) {
      toast.error(formatErrorMessage(err, 'Failed to load API keys.'));
    } finally {
      setLoadingKeys(false);
    }
  };

  // Fetch Webhooks
  const fetchWebhooks = async () => {
    try {
      setLoadingWebhooks(true);
      const { data } = await api.get('/webhooks');
      if (data.success) {
        setWebhooks(data.webhooks || []);
      }
    } catch (err) {
      toast.error(formatErrorMessage(err, 'Failed to load webhooks.'));
    } finally {
      setLoadingWebhooks(false);
    }
  };

  useEffect(() => {
    fetchApiKeys();
    fetchWebhooks();
  }, []);

  // Create API Key
  const handleCreateKey = async (e) => {
    e.preventDefault();
    if (!newKeyName.trim()) return;

    try {
      setCreatingKey(true);
      const scopesArray = newKeyScopes.split(',').map((s) => s.trim()).filter(Boolean);
      const { data } = await api.post('/api-keys', {
        name: newKeyName.trim(),
        scopes: scopesArray,
        expires_in_days: Number(newKeyExpires) || null,
      });

      if (data.success) {
        setGeneratedKeyData(data.apiKey);
        fetchApiKeys();
        setNewKeyName('');
        setIsKeyModalOpen(false);
      }
    } catch (err) {
      toast.error(formatErrorMessage(err, 'Failed to generate API key.'));
    } finally {
      setCreatingKey(false);
    }
  };

  // Revoke API Key
  const handleRevokeKey = async (id) => {
    if (!window.confirm('Are you sure you want to revoke this API key? Applications using it will immediately lose access.')) return;
    try {
      const { data } = await api.patch(`/api-keys/${id}/revoke`);
      if (data.success) {
        toast.success('API key revoked.');
        fetchApiKeys();
      }
    } catch (err) {
      toast.error(formatErrorMessage(err, 'Failed to revoke key.'));
    }
  };

  // Create Webhook
  const handleCreateWebhook = async (e) => {
    e.preventDefault();
    if (!webhookUrl.trim() || !webhookUrl.startsWith('http')) {
      toast.error('Please enter a valid HTTP or HTTPS destination URL.');
      return;
    }

    try {
      setCreatingWebhook(true);
      const { data } = await api.post('/webhooks', {
        url: webhookUrl.trim(),
        description: webhookDesc.trim(),
        events: webhookEvents,
      });

      if (data.success) {
        toast.success('Webhook registered successfully!');
        fetchWebhooks();
        setWebhookUrl('');
        setWebhookDesc('');
        setIsWebhookModalOpen(false);
      }
    } catch (err) {
      toast.error(formatErrorMessage(err, 'Failed to register webhook.'));
    } finally {
      setCreatingWebhook(false);
    }
  };

  // Test Webhook Ping
  const handleTestPing = async (id) => {
    try {
      setTestingWebhookId(id);
      const { data } = await api.post(`/webhooks/${id}/test`);
      if (data.success) {
        const status = data.delivery?.response_status || 'Delivered';
        const ok = data.delivery?.success;
        if (ok) {
          toast.success(`Ping succeeded! HTTP ${status}`);
        } else {
          toast.error(`Ping reached destination with HTTP ${status}: ${data.delivery?.error_message || 'Non-2xx response'}`);
        }
        fetchWebhooks();
      }
    } catch (err) {
      toast.error(formatErrorMessage(err, 'Failed to dispatch test ping.'));
    } finally {
      setTestingWebhookId(null);
    }
  };

  // View Deliveries
  const handleViewDeliveries = async (webhook) => {
    setSelectedWebhookDeliveries(webhook);
    try {
      setLoadingDeliveries(true);
      const { data } = await api.get(`/webhooks/${webhook.id}/deliveries`);
      if (data.success) {
        setDeliveriesList(data.deliveries || []);
      }
    } catch (err) {
      toast.error(formatErrorMessage(err, 'Failed to fetch delivery logs.'));
    } finally {
      setLoadingDeliveries(false);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-6 sm:p-8 shadow-xl">
        <div className="absolute top-0 right-0 -mr-16 -mt-16 w-80 h-80 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-indigo-300 text-xs font-semibold">
              <Code2 className="w-3.5 h-3.5" /> REST API v1 & Webhooks Architecture
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Developer & API Gateway
            </h1>
            <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
              Programmatic access for university systems, bots, and external apps with cryptographically signed webhooks and granular API keys.
            </p>
          </div>

          <a
            href="/api-docs"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold shadow-lg transition-all shrink-0 cursor-pointer"
          >
            <BookOpen className="w-4 h-4" /> Open Swagger UI <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        {/* Tab Navigation */}
        <div className="mt-8 flex flex-wrap gap-2 border-t border-white/10 pt-4">
          <button
            onClick={() => setActiveTab('keys')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeTab === 'keys'
                ? 'bg-white text-slate-900 shadow-md'
                : 'text-white/80 hover:bg-white/10'
            }`}
          >
            <Key className="w-4 h-4" /> API Keys ({apiKeys.length})
          </button>
          <button
            onClick={() => setActiveTab('webhooks')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeTab === 'webhooks'
                ? 'bg-white text-slate-900 shadow-md'
                : 'text-white/80 hover:bg-white/10'
            }`}
          >
            <Webhook className="w-4 h-4" /> Webhook Subscriptions ({webhooks.length})
          </button>
          <button
            onClick={() => setActiveTab('docs')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeTab === 'docs'
                ? 'bg-white text-slate-900 shadow-md'
                : 'text-white/80 hover:bg-white/10'
            }`}
          >
            <Code2 className="w-4 h-4" /> Code Examples & HMAC Verification
          </button>
        </div>
      </div>

      {/* ONE-TIME REVEALED API KEY MODAL */}
      {generatedKeyData && (
        <div className="p-6 rounded-3xl bg-amber-50 border-2 border-amber-300 text-slate-900 space-y-4 shadow-lg animate-in zoom-in-95">
          <div className="flex items-start gap-3">
            <Shield className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-base font-extrabold text-amber-900">
                Save Your Secret API Key Now!
              </h3>
              <p className="text-xs text-amber-800 leading-relaxed">
                For security reasons, BrainSync stores only the SHA-256 hash of this key. This is the <strong>ONLY time</strong> the full token will ever be revealed.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 p-3 bg-white border border-amber-200 rounded-xl font-mono text-xs overflow-x-auto">
            <span className="flex-1 text-slate-800 select-all font-bold">{generatedKeyData.key}</span>
            <button
              onClick={() => handleCopy(generatedKeyData.key, 'Secret key copied!')}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-sans font-bold text-xs shrink-0 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" /> Copy Key
            </button>
          </div>

          <div className="flex justify-end">
            <button
              onClick={() => setGeneratedKeyData(null)}
              className="px-4 py-1.5 bg-slate-900 text-white text-xs font-bold rounded-lg hover:bg-slate-800 cursor-pointer"
            >
              I Have Securely Saved This Key
            </button>
          </div>
        </div>
      )}

      {/* TAB 1: API KEYS */}
      {activeTab === 'keys' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900">Active API Keys</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Manage personal access tokens and service keys used to authenticate against <code className="text-indigo-600 font-mono">/api/v1/*</code>.
              </p>
            </div>
            <button
              onClick={() => setIsKeyModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold shadow-md shadow-indigo-600/20 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Generate New API Key
            </button>
          </div>

          {loadingKeys ? (
            <div className="p-12 text-center text-slate-400">Loading API keys...</div>
          ) : apiKeys.length === 0 ? (
            <div className="p-12 text-center bg-white rounded-3xl border border-slate-200">
              <Key className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-700">No API keys created yet</p>
              <p className="text-xs text-slate-500 mt-1">Generate a key to access BrainSync from Python, mobile apps, or curl.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {apiKeys.map((k) => (
                <div
                  key={k.id}
                  className={`p-5 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    k.is_active ? 'bg-white border-slate-200' : 'bg-slate-50/70 border-slate-200 opacity-60'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900 truncate">{k.name}</span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                          k.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {k.is_active ? 'Active' : 'Revoked'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 font-mono">
                      <span className="font-bold text-slate-700">{k.key_prefix}</span>
                      <span>&bull;</span>
                      <span className="font-sans">Scopes: {(k.scopes || []).join(', ')}</span>
                      <span>&bull;</span>
                      <span className="font-sans">Created: {new Date(k.created_at).toLocaleDateString()}</span>
                      {k.last_used_at && (
                        <>
                          <span>&bull;</span>
                          <span className="font-sans">Last used: {new Date(k.last_used_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        </>
                      )}
                    </div>
                  </div>

                  {k.is_active && (
                    <button
                      onClick={() => handleRevokeKey(k.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-bold transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Revoke Key
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Quick cURL usage guide */}
          <div className="bg-slate-900 text-slate-200 p-5 rounded-2xl space-y-2 text-xs">
            <p className="font-bold text-white flex items-center gap-2">
              <Code2 className="w-4 h-4 text-indigo-400" /> Example cURL Request Using API Key Header:
            </p>
            <pre className="p-3 bg-slate-950 rounded-xl overflow-x-auto text-[11px] text-indigo-300 font-mono">
              curl -X GET "http://localhost:5000/api/v1/resources?limit=5" \{"\n"}
              {"  "}-H "X-API-Key: bs_live_demo1234567890abcdef1234567890ab"
            </pre>
          </div>
        </div>
      )}

      {/* TAB 2: WEBHOOKS */}
      {activeTab === 'webhooks' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900">Event Webhooks</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Register webhook URLs to receive real-time HTTP POST notifications when notes are uploaded or questions asked.
              </p>
            </div>
            <button
              onClick={() => setIsWebhookModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold shadow-md shadow-indigo-600/20 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add Webhook Endpoint
            </button>
          </div>

          {loadingWebhooks ? (
            <div className="p-12 text-center text-slate-400">Loading webhooks...</div>
          ) : webhooks.length === 0 ? (
            <div className="p-12 text-center bg-white rounded-3xl border border-slate-200">
              <Webhook className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-700">No webhooks registered yet</p>
              <p className="text-xs text-slate-500 mt-1">Add an endpoint URL (e.g. from webhook.site) to receive live event payloads.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {webhooks.map((w) => (
                <div key={w.id} className="p-6 rounded-3xl bg-white border border-slate-200 shadow-xs space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{w.description || 'Webhook Destination'}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold uppercase">
                          Active
                        </span>
                      </div>
                      <p className="text-xs font-mono text-indigo-600 break-all">{w.url}</p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => handleTestPing(w.id)}
                        disabled={testingWebhookId === w.id}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {testingWebhookId === w.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        Send Ping
                      </button>

                      <button
                        onClick={() => handleViewDeliveries(w)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-bold text-xs transition-colors cursor-pointer"
                      >
                        <Activity className="w-3.5 h-3.5" /> Logs ({w.totalDeliveries || 0})
                      </button>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-600">Events:</span>
                      {(w.events || []).map((e) => (
                        <span key={e} className="px-2 py-0.5 bg-slate-100 rounded-md font-mono text-[11px] text-slate-700">
                          {e}
                        </span>
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5 font-mono text-[11px]">
                      <span>Secret:</span>
                      <code className="text-slate-700">{w.secret ? `${w.secret.substring(0, 14)}...` : 'whsec_***'}</code>
                      <button
                        onClick={() => handleCopy(w.secret, 'Signing secret copied!')}
                        className="text-slate-400 hover:text-slate-700"
                        title="Copy full secret"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: HMAC VERIFICATION CODE GUIDE */}
      {activeTab === 'docs' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6">
          <div>
            <h2 className="text-xl font-bold text-slate-900">HMAC SHA-256 Signature Verification</h2>
            <p className="text-xs text-slate-500 mt-1">
              BrainSync signs each webhook request using HMAC SHA-256 and transmits the digest in the <code className="text-indigo-600 font-mono">X-BrainSync-Signature</code> header.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Node.js Example */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">Node.js (Express) Verification</span>
              <pre className="p-4 rounded-2xl bg-slate-900 text-slate-200 text-xs font-mono overflow-x-auto leading-relaxed">
{`const crypto = require('crypto');

app.post('/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  const signature = req.headers['x-brainsync-signature'];
  const secret = process.env.BRAINSYNC_WEBHOOK_SECRET;

  const expected = 'sha256=' + crypto
    .createHmac('sha256', secret)
    .update(req.body)
    .digest('hex');

  if (crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
    const event = JSON.parse(req.body.toString());
    console.log('Verified BrainSync Event:', event.event);
    return res.status(200).json({ received: true });
  }

  return res.status(401).send('Invalid signature');
});`}
              </pre>
            </div>

            {/* Python Example */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">Python (FastAPI / Flask) Verification</span>
              <pre className="p-4 rounded-2xl bg-slate-900 text-slate-200 text-xs font-mono overflow-x-auto leading-relaxed">
{`import hmac
import hashlib

def verify_signature(payload_bytes, signature_header, secret):
    expected = "sha256=" + hmac.new(
        secret.encode('utf-8'),
        payload_bytes,
        hashlib.sha256
    ).hexdigest()
    
    return hmac.compare_digest(signature_header, expected)

# In your FastAPI endpoint:
# is_valid = verify_signature(await request.body(), request.headers.get('x-brainsync-signature'), SECRET)`}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: GENERATE KEY */}
      {isKeyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Generate New API Key</h3>
            <form onSubmit={handleCreateKey} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Key Description / Name *
                </label>
                <input
                  type="text"
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                  required
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Scopes (Comma separated)
                </label>
                <input
                  type="text"
                  value={newKeyScopes}
                  onChange={(e) => setNewKeyScopes(e.target.value)}
                  placeholder="read, write"
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Expiration
                </label>
                <select
                  value={newKeyExpires}
                  onChange={(e) => setNewKeyExpires(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800 bg-white"
                >
                  <option value="30">30 Days</option>
                  <option value="90">90 Days</option>
                  <option value="365">1 Year</option>
                  <option value="0">Never Expires</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsKeyModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingKey}
                  className="px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-all shadow-md shadow-indigo-600/20 disabled:opacity-50 cursor-pointer"
                >
                  {creatingKey ? 'Generating...' : 'Generate API Key'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD WEBHOOK */}
      {isWebhookModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Register Webhook Endpoint</h3>
            <form onSubmit={handleCreateWebhook} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Endpoint URL *
                </label>
                <input
                  type="url"
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  placeholder="https://example.edu/webhooks/brainsync"
                  required
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Description
                </label>
                <input
                  type="text"
                  value={webhookDesc}
                  onChange={(e) => setWebhookDesc(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Subscribed Events
                </label>
                <div className="space-y-1.5 text-xs">
                  {['resource.created', 'discussion.created', 'session.scheduled', 'member.joined'].map((evt) => (
                    <label key={evt} className="flex items-center gap-2 text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={webhookEvents.includes(evt)}
                        onChange={(e) => {
                          if (e.target.checked) setWebhookEvents((prev) => [...prev, evt]);
                          else setWebhookEvents((prev) => prev.filter((item) => item !== evt));
                        }}
                        className="rounded text-indigo-600 focus:ring-indigo-500"
                      />
                      <span className="font-mono">{evt}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsWebhookModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingWebhook}
                  className="px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-all shadow-md shadow-indigo-600/20 disabled:opacity-50 cursor-pointer"
                >
                  {creatingWebhook ? 'Registering...' : 'Register Webhook'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: DELIVERY LOGS */}
      {selectedWebhookDeliveries && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">Webhook Delivery Audit Ledger</h3>
                <p className="text-xs text-slate-500 font-mono truncate">{selectedWebhookDeliveries.url}</p>
              </div>
              <button
                onClick={() => setSelectedWebhookDeliveries(null)}
                className="text-slate-400 hover:text-slate-700 text-sm font-bold p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-3">
              {loadingDeliveries ? (
                <div className="py-8 text-center text-slate-400 text-xs">Loading delivery ledger...</div>
              ) : deliveriesList.length === 0 ? (
                <div className="py-8 text-center text-slate-400 text-xs italic">No deliveries recorded yet. Click &quot;Send Ping&quot; to test.</div>
              ) : (
                deliveriesList.map((d) => (
                  <div key={d.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 text-xs space-y-1.5 font-mono">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            d.success ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          HTTP {d.response_status || 'ERR'}
                        </span>
                        <span className="font-bold text-slate-800">{d.event}</span>
                      </div>
                      <span className="text-[10px] text-slate-400 font-sans">
                        {new Date(d.created_at).toLocaleTimeString()} ({d.attempt} {d.attempt === 1 ? 'try' : 'retries'})
                      </span>
                    </div>
                    {d.error_message && (
                      <p className="text-rose-600 text-[11px]">{d.error_message}</p>
                    )}
                    {d.response_body && (
                      <p className="text-slate-500 text-[10px] truncate">Response: {d.response_body}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DeveloperPortalPage;
