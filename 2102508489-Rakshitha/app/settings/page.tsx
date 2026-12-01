"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Check, Copy, Globe, Key, Moon, Plus, Settings, Shield, Sun, Trash2, Webhook, X,
} from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { ErrorNotice } from "@/components/ErrorNotice";
import { requestJson } from "@/lib/client-api";

type ApiKey = { id: string; key_prefix: string; label: string; created_at: string; last_used_at: string | null };
type WebhookEntry = { id: string; url: string; events: string[]; label: string | null; created_at: string };

const ALL_EVENTS = [
  "appointments.created", "appointments.updated", "appointments.deleted",
  "medications.created", "medications.updated", "medications.deleted",
];

export default function SettingsPage() {
  const { dark, toggleTheme } = useTheme();
  const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
  const [webhooks, setWebhooks] = useState<WebhookEntry[]>([]);
  const [newKeyLabel, setNewKeyLabel] = useState("");
  const [generatedKey, setGeneratedKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [whUrl, setWhUrl] = useState("");
  const [whLabel, setWhLabel] = useState("");
  const [whEvents, setWhEvents] = useState<string[]>(["*"]);
  const [addingKey, setAddingKey] = useState(false);
  const [addingWh, setAddingWh] = useState(false);
  const [keyModal, setKeyModal] = useState(false);
  const [whModal, setWhModal] = useState(false);
  const [error, setError] = useState("");

  // For API docs
  const firstKey = apiKeys[0];
  const exampleKey = firstKey
    ? firstKey.key_prefix + "xxxxxxxxxxxxxxxxxxxx"
    : "hm_your_key_here";

  const loadKeys = useCallback(async () => {
    const data = await requestJson<{ keys?: ApiKey[] }>("/api/apikeys");
    setApiKeys(data.keys ?? []);
  }, []);

  const loadWebhooks = useCallback(async () => {
    const wData = await requestJson<{ webhooks?: WebhookEntry[] }>("/api/internal/webhooks");
    setWebhooks(wData.webhooks ?? []);
  }, []);

  const loadSettings = useCallback(async () => {
    setError("");
    try {
      await Promise.all([loadKeys(), loadWebhooks()]);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Please try again.");
    }
  }, [loadKeys, loadWebhooks]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadSettings(), 0);
    return () => window.clearTimeout(timer);
  }, [loadSettings]);

  async function generateKey() {
    if (!newKeyLabel.trim()) return;
    setAddingKey(true);
    setError("");
    try {
      const data = await requestJson<{ key: string }>("/api/apikeys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: newKeyLabel.trim() }),
      });
      setGeneratedKey(data.key);
      setNewKeyLabel("");
      setKeyModal(false);
      await loadKeys();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Please try again.");
    } finally {
      setAddingKey(false);
    }
  }

  async function revokeKey(id: string) {
    if (!confirm("Revoke this API key? This cannot be undone.")) return;
    setError("");
    try {
      await requestJson(`/api/apikeys?id=${id}`, { method: "DELETE" });
      await loadKeys();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Please try again.");
    }
  }

  async function addWebhook() {
    if (!whUrl.trim()) return;
    setAddingWh(true);
    setError("");
    try {
      await requestJson("/api/internal/webhooks/mutate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: whUrl.trim(), events: whEvents, label: whLabel.trim() || null }),
      });
      setWhUrl(""); setWhLabel(""); setWhEvents(["*"]);
      setWhModal(false);
      await loadWebhooks();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Please try again.");
    } finally {
      setAddingWh(false);
    }
  }

  async function deleteWebhook(id: string) {
    if (!confirm("Delete this webhook?")) return;
    setError("");
    try {
      await requestJson("/api/internal/webhooks/mutate", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      await loadWebhooks();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Please try again.");
    }
  }

  async function copyKey(key: string) {
    try {
      await navigator.clipboard.writeText(key);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Clipboard access is unavailable. Select and copy the key manually.");
    }
  }

  function toggleEvent(ev: string) {
    if (ev === "*") { setWhEvents(["*"]); return; }
    setWhEvents((prev) => {
      const without = prev.filter((e) => e !== "*");
      if (without.includes(ev)) {
        const next = without.filter((e) => e !== ev);
        return next.length ? next : ["*"];
      }
      const next = [...without, ev];
      return next.length === ALL_EVENTS.length ? ["*"] : next;
    });
  }

  return (
    <div className="content">
      {error && !keyModal && !whModal && !generatedKey && (
        <ErrorNotice message={error} onRetry={() => void loadSettings()} />
      )}
      <section className="page-header">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" />PREFERENCES</div>
          <h1>Settings</h1>
          <p>Manage your API keys, webhooks, and appearance preferences.</p>
        </div>
      </section>

      <div className="settings-grid">
        {/* Appearance */}
        <div className="settings-card">
          <div className="settings-card-header">
            <div className="settings-card-icon"><Settings size={18} /></div>
            <div>
              <h3>Appearance</h3>
              <p>Choose the look and feel that suits you.</p>
            </div>
          </div>
          <button className="theme-selector" onClick={toggleTheme} id="theme-selector-btn">
            <span className="theme-selector-icon">{dark ? <Moon size={18} /> : <Sun size={18} />}</span>
            <span>
              <strong>{dark ? "Dark mode" : "Light mode"} — Active</strong>
              <small>Switch to {dark ? "light" : "dark"} mode</small>
            </span>
            <span className="theme-toggle-arrow">{dark ? <Sun size={16} /> : <Moon size={16} />}</span>
          </button>
        </div>

        {/* API Keys */}
        <div className="settings-card">
          <div className="settings-card-header">
            <div className="settings-card-icon"><Key size={18} /></div>
            <div>
              <h3>API Keys</h3>
              <p>Use these keys to authenticate external API requests.</p>
            </div>
            <button className="primary-button settings-card-btn" onClick={() => setKeyModal(true)} id="generate-key-btn">
              <Plus size={16} /> Generate key
            </button>
          </div>

          {apiKeys.length === 0 ? (
            <p className="settings-empty">No API keys yet. Generate your first key to access the external API.</p>
          ) : (
            <div className="key-list">
              {apiKeys.map((k) => (
                <div key={k.id} className="key-row">
                  <div className="key-row-info">
                    <strong>{k.label}</strong>
                    <code className="key-prefix">{k.key_prefix}••••••••••••••••••••</code>
                    <span className="key-meta">Created {new Date(k.created_at).toLocaleDateString("en-IN")} {k.last_used_at ? `· Last used ${new Date(k.last_used_at).toLocaleDateString("en-IN")}` : "· Never used"}</span>
                  </div>
                  <button className="icon-button danger-button" onClick={() => revokeKey(k.id)} title="Revoke key"><Trash2 size={15} /></button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Webhook Management */}
        <div className="settings-card">
          <div className="settings-card-header">
            <div className="settings-card-icon"><Webhook size={18} /></div>
            <div>
              <h3>Webhooks</h3>
              <p>Receive real-time notifications when data changes.</p>
            </div>
            <button className="primary-button settings-card-btn" onClick={() => setWhModal(true)} id="add-webhook-btn">
              <Plus size={16} /> Add webhook
            </button>
          </div>

          {webhooks.length === 0 ? (
            <p className="settings-empty">No webhooks registered. Add one to receive event notifications.</p>
          ) : (
            <div className="webhook-list">
              {webhooks.map((wh) => (
                <div key={wh.id} className="webhook-row">
                  <div className="webhook-row-icon"><Globe size={16} /></div>
                  <div className="webhook-row-info">
                    <strong>{wh.label ?? "Webhook"}</strong>
                    <code className="webhook-url">{wh.url}</code>
                    <div className="webhook-events">
                      {wh.events.map((e) => <span key={e} className="event-chip">{e}</span>)}
                    </div>
                  </div>
                  <button className="icon-button danger-button" onClick={() => deleteWebhook(wh.id)} title="Delete"><Trash2 size={15} /></button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* API Documentation */}
        <div className="settings-card api-docs-card">
          <div className="settings-card-header">
            <div className="settings-card-icon"><Shield size={18} /></div>
            <div>
              <h3>API Reference</h3>
              <p>Use these endpoints to integrate HealthMate with external applications.</p>
            </div>
          </div>
          <div className="api-docs">
            <div className="api-doc-item">
              <div className="api-method get">GET</div>
              <div className="api-doc-info">
                <code>/api/appointments</code>
                <span>List all appointments</span>
              </div>
            </div>
            <pre className="api-code">curl -H &quot;Authorization: Bearer {exampleKey}&quot; \<br />     http://localhost:3000/api/appointments</pre>

            <div className="api-doc-item">
              <div className="api-method post">POST</div>
              <div className="api-doc-info">
                <code>/api/appointments</code>
                <span>Create an appointment</span>
              </div>
            </div>
            <pre className="api-code">{`curl -X POST -H "Authorization: Bearer ${exampleKey}" \\
     -H "Content-Type: application/json" \\
     -d '{"doctor":"Dr. Smith","date":"2026-12-01","time":"10:00"}' \\
     http://localhost:3000/api/appointments`}</pre>

            <div className="api-doc-item">
              <div className="api-method get">GET</div>
              <div className="api-doc-info">
                <code>/api/medications</code>
                <span>List all medications</span>
              </div>
            </div>
            <div className="api-doc-item">
              <div className="api-method post">POST</div>
              <div className="api-doc-info">
                <code>/api/webhooks</code>
                <span>Register a webhook endpoint</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Generated key reveal modal */}
      {generatedKey && (
        <div className="modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) setGeneratedKey(null); }}>
          <div className="modal" role="dialog">
            <div className="modal-header">
              <div>
                <span className="panel-kicker">SECURITY</span>
                <h3>Save your API key</h3>
                <p>This is the only time you&apos;ll see this key. Copy it now.</p>
              </div>
              <button className="icon-button" onClick={() => setGeneratedKey(null)}><X size={19} /></button>
            </div>
            {error && <ErrorNotice message={error} />}
            <div className="key-reveal">
              <code>{generatedKey}</code>
              <button className="icon-button" onClick={() => copyKey(generatedKey)} title="Copy">
                {copied ? <Check size={16} /> : <Copy size={16} />}
              </button>
            </div>
            <button className="primary-button modal-submit" onClick={() => setGeneratedKey(null)}>
              <Check size={16} /> I&apos;ve saved my key
            </button>
          </div>
        </div>
      )}

      {/* Key generation modal */}
      {keyModal && (
        <div className="modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) setKeyModal(false); }}>
          <div className="modal" role="dialog">
            <div className="modal-header">
              <div>
                <span className="panel-kicker">API KEYS</span>
                <h3>Generate API key</h3>
              </div>
              <button className="icon-button" onClick={() => setKeyModal(false)}><X size={19} /></button>
            </div>
            {error && <ErrorNotice message={error} />}
            <label>Key label *<input value={newKeyLabel} onChange={(e) => setNewKeyLabel(e.target.value)} placeholder="e.g. My Integration" autoFocus /></label>
            <button className="primary-button modal-submit" onClick={generateKey} disabled={addingKey || !newKeyLabel.trim()}>
              <Key size={16} /> {addingKey ? "Generating…" : "Generate key"}
            </button>
          </div>
        </div>
      )}

      {/* Webhook modal */}
      {whModal && (
        <div className="modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) setWhModal(false); }}>
          <div className="modal" role="dialog">
            <div className="modal-header">
              <div>
                <span className="panel-kicker">WEBHOOKS</span>
                <h3>Register webhook</h3>
              </div>
              <button className="icon-button" onClick={() => setWhModal(false)}><X size={19} /></button>
            </div>
            {error && <ErrorNotice message={error} />}
            <label>Webhook URL *<input value={whUrl} onChange={(e) => setWhUrl(e.target.value)} placeholder="https://your-app.com/webhook" /></label>
            <label>Label (optional)<input value={whLabel} onChange={(e) => setWhLabel(e.target.value)} placeholder="e.g. My App Notifications" /></label>
            <div className="webhook-events-picker">
              <p className="form-label">Events to subscribe</p>
              <div className="event-chips-picker">
                <button className={`event-chip-btn ${whEvents.includes("*") ? "active" : ""}`} onClick={() => setWhEvents(["*"])}>All events (*)</button>
                {ALL_EVENTS.map((ev) => (
                  <button key={ev} className={`event-chip-btn ${whEvents.includes(ev) ? "active" : ""}`} onClick={() => toggleEvent(ev)}>{ev}</button>
                ))}
              </div>
            </div>
            <button className="primary-button modal-submit" onClick={addWebhook} disabled={addingWh || !whUrl.trim()}>
              <Webhook size={16} /> {addingWh ? "Adding…" : "Register webhook"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
