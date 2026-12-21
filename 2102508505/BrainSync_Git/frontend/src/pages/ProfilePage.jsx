import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { authApi, v1Api } from '../services/api';
import {
  User,
  Key,
  Webhook,
  Download,
  Copy,
  Check,
  Plus,
  Trash2,
  Terminal,
  ExternalLink,
} from 'lucide-react';
import { Badge } from '../components/common/Badge';
import { Modal } from '../components/common/Modal';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import toast from 'react-hot-toast';

export default function ProfilePage() {
  const { user, updateUser } = useAuth();
  const [activeTab, setActiveTab] = useState('profile');

  // Profile Form
  const [profileForm, setProfileForm] = useState({
    full_name: user?.full_name || '',
    college: user?.college || '',
    branch: user?.branch || '',
    semester: user?.semester || 1,
    bio: user?.bio || '',
  });
  const [saving, setSaving] = useState(false);

  // API Keys
  const [keys, setKeys] = useState([]);
  const [loadingKeys, setLoadingKeys] = useState(false);
  const [keyModalOpen, setKeyModalOpen] = useState(false);
  const [keyName, setKeyName] = useState('');
  const [newKey, setNewKey] = useState(null);
  const [copiedKey, setCopiedKey] = useState(false);

  // Webhooks
  const [webhooks, setWebhooks] = useState([]);
  const [loadingWebhooks, setLoadingWebhooks] = useState(false);
  const [webhookModalOpen, setWebhookModalOpen] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState('');

  const fetchKeys = async () => {
    try {
      setLoadingKeys(true);
      const res = await v1Api.listKeys();
      if (res.success) setKeys(res.keys || []);
    } catch (e) {
      // ignore
    } finally {
      setLoadingKeys(false);
    }
  };

  const fetchWebhooks = async () => {
    try {
      setLoadingWebhooks(true);
      const res = await v1Api.listWebhooks();
      if (res.success) setWebhooks(res.webhooks || []);
    } catch (e) {
      // ignore
    } finally {
      setLoadingWebhooks(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'developer') {
      fetchKeys();
      fetchWebhooks();
    }
  }, [activeTab]);

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const res = await authApi.updateProfile(profileForm);
      if (res.success) {
        toast.success('Academic profile updated!');
        updateUser(res.user);
      }
    } catch (err) {
      toast.error('Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateKey = async (e) => {
    e.preventDefault();
    if (!keyName.trim()) return;

    try {
      const res = await v1Api.createKey({ name: keyName.trim(), scopes: ['read', 'write'] });
      if (res.success) {
        setNewKey(res.api_key);
        setKeyName('');
        fetchKeys();
      }
    } catch (err) {
      toast.error('Failed to create key');
    }
  };

  const handleRevokeKey = async (id) => {
    try {
      const res = await v1Api.revokeKey(id);
      if (res.success) {
        toast.success('Key revoked');
        fetchKeys();
      }
    } catch (err) {
      toast.error('Failed to revoke key');
    }
  };

  const handleCreateWebhook = async (e) => {
    e.preventDefault();
    if (!webhookUrl.trim()) return;

    try {
      const res = await v1Api.createWebhook({ url: webhookUrl.trim(), events: ['*'] });
      if (res.success) {
        toast.success('Webhook registered');
        setWebhookModalOpen(false);
        setWebhookUrl('');
        fetchWebhooks();
      }
    } catch (err) {
      toast.error('Failed to register webhook');
    }
  };

  const handleDeleteWebhook = async (id) => {
    try {
      const res = await v1Api.deleteWebhook(id);
      if (res.success) {
        toast.success('Webhook removed');
        fetchWebhooks();
      }
    } catch (err) {
      toast.error('Failed to delete webhook');
    }
  };

  const copyKeyText = (text) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(true);
    toast.success('API Key copied!');
    setTimeout(() => setCopiedKey(false), 2000);
  };

  const handleExportData = async (type) => {
    try {
      const res = type === 'groups' ? await v1Api.exportGroups() : await v1Api.exportResources();
      if (res.success) {
        const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `brainsync_${type}_export.json`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success(`Exported ${res.count} ${type} records!`);
      }
    } catch (err) {
      toast.error('Export failed: Requires valid API Key or active session.');
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Header */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-3xl p-6 sm:p-8 mb-8 shadow-xl flex items-center justify-between">
        <div className="flex items-center gap-4">
          <img
            src={user?.avatar_url || `https://api.dicebear.com/7.x/initials/svg?seed=${user?.full_name}`}
            alt={user?.full_name}
            className="w-16 h-16 rounded-2xl object-cover ring-2 ring-lime-400/40"
          />
          <div>
            <h1 className="text-2xl font-black text-white">{user?.full_name}</h1>
            <p className="text-xs text-zinc-400">{user?.email}</p>
            <span className="inline-block mt-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-lime-400/10 text-lime-400 border border-lime-400/20">
              {user?.college || 'University Student'}
            </span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-6 border-b border-zinc-800 pb-2">
        <button
          onClick={() => setActiveTab('profile')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'profile' ? 'bg-lime-400 text-black' : 'text-zinc-400 hover:text-white'
          }`}
        >
          <User className="w-3.5 h-3.5" /> Academic Profile
        </button>
        <button
          onClick={() => setActiveTab('developer')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'developer' ? 'bg-lime-400 text-black' : 'text-zinc-400 hover:text-white'
          }`}
        >
          <Terminal className="w-3.5 h-3.5" /> Developer API & Exports
        </button>
      </div>

      {/* Profile Tab */}
      {activeTab === 'profile' && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-xl">
          <form onSubmit={handleProfileSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-zinc-300 mb-1.5">Full Name</label>
              <input
                type="text"
                required
                value={profileForm.full_name}
                onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })}
                className="w-full px-4 py-2.5 text-xs bg-zinc-900 border border-zinc-800 rounded-xl text-white focus:border-lime-400"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-zinc-300 mb-1.5">College / University</label>
                <input
                  type="text"
                  value={profileForm.college}
                  onChange={(e) => setProfileForm({ ...profileForm, college: e.target.value })}
                  className="w-full px-4 py-2.5 text-xs bg-zinc-900 border border-zinc-800 rounded-xl text-white focus:border-lime-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-300 mb-1.5">Branch / Major</label>
                <input
                  type="text"
                  value={profileForm.branch}
                  onChange={(e) => setProfileForm({ ...profileForm, branch: e.target.value })}
                  className="w-full px-4 py-2.5 text-xs bg-zinc-900 border border-zinc-800 rounded-xl text-white focus:border-lime-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-zinc-300 mb-1.5">Current Semester</label>
              <select
                value={profileForm.semester}
                onChange={(e) => setProfileForm({ ...profileForm, semester: e.target.value })}
                className="w-full px-3 py-2.5 text-xs bg-zinc-900 border border-zinc-800 rounded-xl text-white"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                  <option key={s} value={s}>Semester {s}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-zinc-300 mb-1.5">Academic Bio</label>
              <textarea
                rows={3}
                value={profileForm.bio}
                onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
                className="w-full px-4 py-2 text-xs bg-zinc-900 border border-zinc-800 rounded-xl text-white focus:border-lime-400"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-3 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl shadow-md transition-all disabled:opacity-50"
            >
              {saving ? 'Saving Changes...' : 'Save Profile Changes'}
            </button>
          </form>
        </div>
      )}

      {/* Developer Tab */}
      {activeTab === 'developer' && (
        <div className="space-y-6">
          {/* Data Export Card */}
          <div className="bg-zinc-950 border border-zinc-800 rounded-3xl p-6 shadow-xl">
            <h3 className="text-base font-bold text-white mb-1">Data Export Endpoints</h3>
            <p className="text-xs text-zinc-400 mb-4">Export study groups and academic resource metadata in JSON format.</p>
            <div className="flex gap-3">
              <button
                onClick={() => handleExportData('groups')}
                className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-lime-400 border border-zinc-800 font-bold text-xs rounded-xl flex items-center gap-2"
              >
                <Download className="w-4 h-4" /> Export Groups JSON
              </button>
              <button
                onClick={() => handleExportData('resources')}
                className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-lime-400 border border-zinc-800 font-bold text-xs rounded-xl flex items-center gap-2"
              >
                <Download className="w-4 h-4" /> Export Resources JSON
              </button>
              <a
                href="/api-docs"
                target="_blank"
                rel="noreferrer"
                className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-800 font-bold text-xs rounded-xl flex items-center gap-2"
              >
                <ExternalLink className="w-4 h-4" /> Swagger UI
              </a>
            </div>
          </div>

          {/* API Keys Card */}
          <div className="bg-zinc-950 border border-zinc-800 rounded-3xl p-6 shadow-xl">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-base font-bold text-white">External API Keys</h3>
                <p className="text-xs text-zinc-400">Authenticate external programmatic requests via X-API-Key header.</p>
              </div>
              <button
                onClick={() => {
                  setNewKey(null);
                  setKeyModalOpen(true);
                }}
                className="px-4 py-2 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl shadow-md flex items-center gap-2"
              >
                <Plus className="w-3.5 h-3.5" /> Generate Key
              </button>
            </div>

            {loadingKeys ? (
              <LoadingSpinner text="Loading keys..." />
            ) : keys.length === 0 ? (
              <p className="text-xs text-zinc-500 py-6 text-center">No API keys generated yet.</p>
            ) : (
              <div className="divide-y divide-zinc-800">
                {keys.map((k) => (
                  <div key={k.id} className="py-3.5 flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="text-xs font-bold text-white">{k.name}</span>
                        <Badge variant={k.is_active ? 'emerald' : 'rose'} size="xs">
                          {k.is_active ? 'Active' : 'Revoked'}
                        </Badge>
                      </div>
                      <span className="text-[11px] font-mono text-zinc-500">{k.key_prefix}••••••••</span>
                    </div>

                    {k.is_active && (
                      <button
                        onClick={() => handleRevokeKey(k.id)}
                        className="text-xs text-rose-400 hover:underline"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Webhooks Card */}
          <div className="bg-zinc-950 border border-zinc-800 rounded-3xl p-6 shadow-xl">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-base font-bold text-white">Event Webhooks</h3>
                <p className="text-xs text-zinc-400">Receive HTTP POST payloads signed with HMAC SHA-256 for platform events.</p>
              </div>
              <button
                onClick={() => setWebhookModalOpen(true)}
                className="px-4 py-2 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl shadow-md flex items-center gap-2"
              >
                <Plus className="w-3.5 h-3.5" /> Register Webhook
              </button>
            </div>

            {loadingWebhooks ? (
              <LoadingSpinner text="Loading webhooks..." />
            ) : webhooks.length === 0 ? (
              <p className="text-xs text-zinc-500 py-6 text-center">No webhooks registered.</p>
            ) : (
              <div className="divide-y divide-zinc-800">
                {webhooks.map((w) => (
                  <div key={w.id} className="py-3.5 flex items-center justify-between">
                    <div>
                      <span className="text-xs font-mono font-bold text-white block">{w.url}</span>
                      <span className="text-[11px] text-zinc-500">
                        Deliveries: {w.delivery_count || 0}
                      </span>
                    </div>
                    <button
                      onClick={() => handleDeleteWebhook(w.id)}
                      className="p-1.5 text-rose-400 hover:bg-rose-500/10 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Key Modal */}
      <Modal isOpen={keyModalOpen} onClose={() => setKeyModalOpen(false)} title="Generate API Key">
        {newKey ? (
          <div className="space-y-4">
            <div className="p-3 bg-zinc-900 border border-lime-500/30 rounded-xl text-zinc-300 text-xs">
              ⚠️ Copy this API key now. It will never be shown again.
            </div>
            <div className="flex items-center gap-2 p-3 bg-black border border-zinc-800 rounded-xl font-mono text-lime-400 text-xs">
              <span className="flex-1 truncate">{newKey}</span>
              <button onClick={() => copyKeyText(newKey)} className="p-1 text-zinc-400 hover:text-white">
                {copiedKey ? <Check className="w-4 h-4 text-lime-400" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
            <button
              onClick={() => setKeyModalOpen(false)}
              className="w-full py-2.5 bg-lime-400 text-black font-extrabold text-xs rounded-xl"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleCreateKey} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-zinc-300 mb-1.5">Key Name *</label>
              <input
                type="text"
                required
                value={keyName}
                onChange={(e) => setKeyName(e.target.value)}
                className="w-full px-4 py-2 text-xs bg-zinc-950 border border-zinc-800 rounded-xl text-white focus:border-lime-400"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl"
            >
              Generate Live API Key
            </button>
          </form>
        )}
      </Modal>

      {/* Webhook Modal */}
      <Modal isOpen={webhookModalOpen} onClose={() => setWebhookModalOpen(false)} title="Register Webhook Endpoint">
        <form onSubmit={handleCreateWebhook} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-zinc-300 mb-1.5">HTTPS Endpoint URL *</label>
            <input
              type="url"
              required
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="https://your-service.com/webhook"
              className="w-full px-4 py-2 text-xs bg-zinc-950 border border-zinc-800 rounded-xl text-white focus:border-lime-400"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl"
          >
            Register Webhook
          </button>
        </form>
      </Modal>
    </div>
  );
}
