"use client";

import React, { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { formatDate } from "@/lib/utils";
import {
  KeyRound,
  Webhook,
  Plus,
  Copy,
  Check,
  Trash2,
  Send,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Database,
  Play,
  Terminal,
} from "lucide-react";

interface ApiKeyItem {
  id: string;
  name: string;
  keyPrefix: string;
  isActive: boolean;
  createdAt: string;
  lastUsedAt?: string;
}

interface WebhookSubItem {
  id: string;
  url: string;
  secret: string;
  eventTypes: string[];
  isActive: boolean;
  createdAt: string;
}

interface WebhookLogItem {
  id: string;
  webhookId: string;
  url: string;
  event: string;
  payload: any;
  responseStatus?: number;
  errorMessage?: string;
  dispatchedAt: string;
  durationMs: number;
  success: boolean;
}

export default function DevelopersConsolePage() {
  const [activeTab, setActiveTab] = useState<"keys" | "webhooks" | "health">("keys");

  // API Keys state
  const [apiKeys, setApiKeys] = useState<ApiKeyItem[]>([]);
  const [newKeyName, setNewKeyName] = useState("");
  const [generatedRawKey, setGeneratedRawKey] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Webhooks state
  const [subscriptions, setSubscriptions] = useState<WebhookSubItem[]>([]);
  const [webhookLogs, setWebhookLogs] = useState<WebhookLogItem[]>([]);
  const [webhookUrl, setWebhookUrl] = useState("");
  const [selectedEvents, setSelectedEvents] = useState<string[]>([
    "complaint.submitted",
    "complaint.assigned",
    "complaint.status_updated",
    "complaint.resolved",
  ]);
  const [webhookError, setWebhookError] = useState("");
  const [webhookSuccess, setWebhookSuccess] = useState("");
  const [testingWebhook, setTestingWebhook] = useState(false);

  // System health state
  const [healthData, setHealthData] = useState<any>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);

  const loadApiKeys = async () => {
    try {
      const res = await fetch("/api/keys");
      const json = await res.json();
      if (json.data) setApiKeys(json.data);
    } catch {
      // ignore
    }
  };

  const loadWebhooks = async () => {
    try {
      const res = await fetch("/api/webhooks/manage");
      const json = await res.json();
      if (json.subscriptions) setSubscriptions(json.subscriptions);
      if (json.logs) setWebhookLogs(json.logs);
    } catch {
      // ignore
    }
  };

  const runHealthCheck = async () => {
    setCheckingHealth(true);
    try {
      const res = await fetch("/api/db-check");
      const json = await res.json();
      setHealthData(json);
    } catch (e: any) {
      setHealthData({ status: "error", message: e.message });
    } finally {
      setCheckingHealth(false);
    }
  };

  useEffect(() => {
    loadApiKeys();
    loadWebhooks();
    runHealthCheck();
  }, []);

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleGenerateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim()) return;
    const res = await fetch("/api/keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newKeyName.trim() }),
    });
    const json = await res.json();
    if (res.ok && json.data) {
      setGeneratedRawKey(json.data.rawKey);
      setNewKeyName("");
      loadApiKeys();
    } else {
      alert(json.error?.message || "Failed to generate API key");
    }
  };

  const handleRevokeKey = async (id: string) => {
    await fetch(`/api/keys/${id}`, { method: "DELETE" });
    loadApiKeys();
  };

  const handleCreateWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    setWebhookError("");
    setWebhookSuccess("");

    const res = await fetch("/api/webhooks/manage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: webhookUrl.trim(),
        eventTypes: selectedEvents,
      }),
    });

    const json = await res.json();
    if (!res.ok) {
      setWebhookError(json.error?.message || "Failed to register webhook");
      return;
    }

    setWebhookUrl("");
    setWebhookSuccess("Webhook registered successfully with HMAC secret!");
    loadWebhooks();
    setTimeout(() => setWebhookSuccess(""), 4000);
  };

  const handleToggleWebhook = async (id: string) => {
    await fetch("/api/webhooks/manage", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    loadWebhooks();
  };

  const handleDeleteWebhook = async (id: string) => {
    await fetch(`/api/webhooks/manage?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    loadWebhooks();
  };

  const handleFireTestWebhook = async () => {
    setTestingWebhook(true);
    setWebhookError("");
    setWebhookSuccess("");
    try {
      const res = await fetch("/api/webhooks/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "test",
          event: "complaint.submitted",
        }),
      });
      const json = await res.json();
      setWebhookSuccess(json.message || "Test webhook dispatched!");
      await loadWebhooks();
    } catch (err: any) {
      setWebhookError(err.message);
    } finally {
      setTestingWebhook(false);
    }
  };

  const toggleEventCheckbox = (ev: string) => {
    if (selectedEvents.includes(ev)) {
      setSelectedEvents(selectedEvents.filter((item) => item !== ev));
    } else {
      setSelectedEvents([...selectedEvents, ev]);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              Developer API Keys & Webhook Console
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Manage SHA-256 hashed external API keys, subscribe to signed lifecycle webhooks, and verify system connectivity
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 bg-white p-1.5 rounded-xl border border-slate-200 shadow-sm w-fit text-xs">
          <button
            onClick={() => setActiveTab("keys")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold transition-colors ${
              activeTab === "keys"
                ? "bg-blue-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <KeyRound className="w-4 h-4" />
            <span>API Keys ({apiKeys.length})</span>
          </button>

          <button
            onClick={() => setActiveTab("webhooks")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold transition-colors ${
              activeTab === "webhooks"
                ? "bg-blue-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Webhook className="w-4 h-4" />
            <span>Webhooks & Logs ({subscriptions.length})</span>
          </button>

          <button
            onClick={() => setActiveTab("health")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold transition-colors ${
              activeTab === "health"
                ? "bg-blue-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Database className="w-4 h-4" />
            <span>Database & Health</span>
          </button>
        </div>

        {/* TAB 1: API KEYS */}
        {activeTab === "keys" && (
          <div className="space-y-6">
            {/* Generate Key Card */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
              <h2 className="text-sm font-bold text-slate-900">
                Generate New External API Key
              </h2>
              <form
                onSubmit={handleGenerateKey}
                className="flex flex-col sm:flex-row gap-3"
              >
                <input
                  type="text"
                  required
                  placeholder="Client Name (e.g. College ERP Mobile App / IoT Sensor Gateway)"
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                  className="flex-1 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-sm"
                >
                  <Plus className="w-4 h-4" />
                  <span>Generate Secret Key</span>
                </button>
              </form>

              {generatedRawKey && (
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-2 text-xs">
                  <div className="flex items-center gap-2 font-bold text-emerald-900">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>API Key Created — Copy It Now!</span>
                  </div>
                  <p className="text-emerald-800">
                    For security, only the SHA-256 hash is stored in the database. You will not be able to view the raw token again.
                  </p>
                  <div className="flex items-center gap-2 bg-white p-2.5 rounded-lg border border-emerald-200">
                    <code className="font-mono text-xs text-slate-900 flex-1 break-all">
                      {generatedRawKey}
                    </code>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(generatedRawKey, "new-key")}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-semibold"
                    >
                      {copiedId === "new-key" ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-slate-800">
                    Built-in Development Test Key:
                  </span>{" "}
                  <code className="font-mono bg-white px-2 py-0.5 rounded border border-slate-200 text-blue-700">
                    cmp_live_college_test_key_987654321
                  </code>
                </div>
                <button
                  onClick={() =>
                    copyToClipboard("cmp_live_college_test_key_987654321", "dev-key")
                  }
                  className="text-blue-600 hover:underline font-semibold inline-flex items-center gap-1"
                >
                  {copiedId === "dev-key" ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Test Key</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Keys Table */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[11px]">
                    <tr>
                      <th className="py-3 px-4">Client Name</th>
                      <th className="py-3 px-4">Key Prefix</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Created</th>
                      <th className="py-3 px-4">Last Used</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                    {apiKeys.map((k) => (
                      <tr key={k.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-bold text-slate-900">
                          {k.name}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600">
                          {k.keyPrefix}
                        </td>
                        <td className="py-3 px-4">
                          {k.isActive ? (
                            <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full text-[11px] font-semibold">
                              Active
                            </span>
                          ) : (
                            <span className="bg-rose-50 text-rose-700 border border-rose-200 px-2 py-0.5 rounded-full text-[11px] font-semibold">
                              Revoked
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-500">
                          {formatDate(k.createdAt).split(",")[0]}
                        </td>
                        <td className="py-3 px-4 text-slate-500">
                          {k.lastUsedAt ? formatDate(k.lastUsedAt) : "Never"}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {k.isActive && (
                            <button
                              onClick={() => handleRevokeKey(k.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded font-semibold transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Revoke</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: WEBHOOKS & LOGS */}
        {activeTab === "webhooks" && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Register Webhook Endpoint
                  </h2>
                  <p className="text-xs text-slate-500">
                    Protected against SSRF; payloads are signed with HMAC SHA-256
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setWebhookUrl(
                      typeof window !== "undefined"
                        ? `${window.location.origin}/api/webhooks/test-receiver`
                        : "http://localhost:3000/api/webhooks/test-receiver"
                    )
                  }
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  Use Local Test Receiver URL
                </button>
              </div>

              {webhookError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{webhookError}</span>
                </div>
              )}

              {webhookSuccess && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-700 text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{webhookSuccess}</span>
                </div>
              )}

              <form onSubmit={handleCreateWebhook} className="space-y-3">
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="url"
                    required
                    placeholder="https://your-campus-erp.edu/webhooks/campusfix"
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    className="flex-1 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-sm"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Subscribe Endpoint</span>
                  </button>
                </div>

                <div className="flex flex-wrap gap-3 text-xs">
                  {[
                    "complaint.submitted",
                    "complaint.assigned",
                    "complaint.status_updated",
                    "complaint.resolved",
                  ].map((ev) => (
                    <label
                      key={ev}
                      className="inline-flex items-center gap-1.5 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={selectedEvents.includes(ev)}
                        onChange={() => toggleEventCheckbox(ev)}
                        className="rounded text-blue-600"
                      />
                      <code className="text-[11px] font-mono text-slate-700">
                        {ev}
                      </code>
                    </label>
                  ))}
                </div>
              </form>
            </div>

            {/* Active Subscriptions */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  Active Webhook Subscriptions
                </h3>
                <button
                  onClick={handleFireTestWebhook}
                  disabled={testingWebhook || subscriptions.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold rounded-lg shadow-sm"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{testingWebhook ? "Sending..." : "Fire Test Event"}</span>
                </button>
              </div>

              {subscriptions.length > 0 ? (
                <div className="space-y-3">
                  {subscriptions.map((sub) => (
                    <div
                      key={sub.id}
                      className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              sub.isActive ? "bg-emerald-500" : "bg-slate-400"
                            }`}
                          />
                          <span className="font-mono font-bold text-slate-900 break-all">
                            {sub.url}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {sub.eventTypes.map((ev) => (
                            <span
                              key={ev}
                              className="bg-white border border-slate-200 px-2 py-0.5 rounded font-mono text-[10px] text-slate-600"
                            >
                              {ev}
                            </span>
                          ))}
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-2">
                          <span>HMAC Secret:</span>
                          <code className="bg-white px-1.5 py-0.5 rounded border border-slate-200 font-mono">
                            {sub.secret}
                          </code>
                          <button
                            onClick={() => copyToClipboard(sub.secret, sub.id)}
                            className="text-blue-600 hover:underline font-semibold"
                          >
                            {copiedId === sub.id ? "Copied" : "Copy"}
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => handleToggleWebhook(sub.id)}
                          className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg font-semibold text-slate-700"
                        >
                          {sub.isActive ? "Pause" : "Resume"}
                        </button>
                        <button
                          onClick={() => handleDeleteWebhook(sub.id)}
                          className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-lg"
                          title="Delete subscription"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8 bg-slate-50 rounded-xl border border-dashed border-slate-200 text-xs text-slate-500">
                  No webhook endpoints registered yet. Click &quot;Use Local Test Receiver URL&quot; above to test live delivery!
                </div>
              )}
            </div>

            {/* Delivery Logs */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  Webhook Delivery Logs ({webhookLogs.length})
                </h3>
                <button
                  onClick={loadWebhooks}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Refresh</span>
                </button>
              </div>

              {webhookLogs.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px]">
                      <tr>
                        <th className="py-2.5 px-3">Timestamp</th>
                        <th className="py-2.5 px-3">Event</th>
                        <th className="py-2.5 px-3">Target URL</th>
                        <th className="py-2.5 px-3">HTTP Status</th>
                        <th className="py-2.5 px-3">Latency</th>
                        <th className="py-2.5 px-3">Result</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                      {webhookLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                            {formatDate(log.dispatchedAt)}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-indigo-700 font-semibold">
                            {log.event}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-600 max-w-[200px] truncate">
                            {log.url}
                          </td>
                          <td className="py-2.5 px-3 font-mono">
                            {log.responseStatus || "ERR"}
                          </td>
                          <td className="py-2.5 px-3 text-slate-500">
                            {log.durationMs} ms
                          </td>
                          <td className="py-2.5 px-3">
                            {log.success ? (
                              <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full text-[10px] font-semibold">
                                Delivered
                              </span>
                            ) : (
                              <span
                                title={log.errorMessage}
                                className="bg-rose-50 text-rose-700 border border-rose-200 px-2 py-0.5 rounded-full text-[10px] font-semibold"
                              >
                                Failed {log.errorMessage ? `(${log.errorMessage})` : ""}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-slate-500 py-4 text-center">
                  No webhook deliveries recorded yet.
                </p>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: DATABASE & SYSTEM HEALTH */}
        {activeTab === "health" && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Supabase & Environment Health Diagnostic
                </h2>
                <p className="text-xs text-slate-500">
                  Live check from /api/db-check endpoint
                </p>
              </div>
              <button
                onClick={runHealthCheck}
                disabled={checkingHealth}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-sm"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${checkingHealth ? "animate-spin" : ""}`}
                />
                <span>Re-run Check</span>
              </button>
            </div>

            {healthData && (
              <pre className="bg-slate-900 text-emerald-400 p-4 rounded-xl text-xs font-mono overflow-x-auto">
                {JSON.stringify(healthData, null, 2)}
              </pre>
            )}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

