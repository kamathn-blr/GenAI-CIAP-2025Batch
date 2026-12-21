"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface WebhookRecord {
  id: string;
  url: string;
  events: string[];
  is_active: boolean;
  created_at: string;
  secret?: string;
}

interface WebhookLogRecord {
  id: string;
  webhook_id: string;
  event: string;
  status_code: number | null;
  created_at: string;
}

export default function WebhooksPage() {
  const [webhooks, setWebhooks] = useState<WebhookRecord[]>([]);
  const [logs, setLogs] = useState<WebhookLogRecord[]>([]);
  const [url, setUrl] = useState("");
  const [selectedEvents, setSelectedEvents] = useState<string[]>([
    "paper.generated",
    "paper.deleted",
  ]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newSecret, setNewSecret] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    async function loadData() {
      try {
        const res = await fetch("/api/webhooks");
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || "Failed to load webhooks.");
        if (!ignore) {
          setWebhooks(data.webhooks ?? []);
          setLogs(data.logs ?? []);
        }
      } catch (err) {
        if (!ignore) {
          setError(err instanceof Error ? err.message : "Failed to load webhooks.");
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    }
    loadData();
    return () => {
      ignore = true;
    };
  }, []);

  function toggleEvent(ev: string) {
    setSelectedEvents((prev) =>
      prev.includes(ev) ? prev.filter((item) => item !== ev) : [...prev, ev]
    );
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!url.trim()) return;

    setCreating(true);
    setError(null);
    setNewSecret(null);

    try {
      const res = await fetch("/api/webhooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim(), events: selectedEvents }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to register webhook.");

      setNewSecret(data.webhook.secret);
      setWebhooks((prev) => [data.webhook, ...prev]);
      setUrl("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to register webhook.");
    } finally {
      setCreating(false);
    }
  }

  async function handleTest(id: string) {
    setError(null);
    try {
      const res = await fetch("/api/webhooks/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ webhook_id: id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to send test.");
      const refresh = await fetch("/api/webhooks");
      const refreshedData = await refresh.json();
      if (refresh.ok) {
        setWebhooks(refreshedData.webhooks ?? []);
        setLogs(refreshedData.logs ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send test.");
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    try {
      const res = await fetch(`/api/webhooks?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to delete webhook.");
      setWebhooks((prev) => prev.filter((w) => w.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete webhook.");
    }
  }

  return (
    <div className="min-h-screen bg-white text-neutral-900">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-4 py-8 sm:px-6">
        <Link
          href="/"
          className="text-lg font-semibold tracking-tight text-neutral-900"
        >
          Paper<span className="text-indigo-600">Gen</span>
        </Link>
        <div className="flex items-center gap-5">
          <Link
            href="/history"
            className="text-sm font-medium text-neutral-500 transition-colors hover:text-neutral-900"
          >
            History
          </Link>
          <Link
            href="/keys"
            className="text-sm font-medium text-neutral-500 transition-colors hover:text-neutral-900"
          >
            API Keys
          </Link>
          <Link
            href="/"
            className="text-sm font-medium text-indigo-600 transition-colors hover:text-indigo-700"
          >
            New Paper
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl space-y-8 px-4 pb-20 sm:px-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
            Webhooks
          </h1>
          <p className="text-sm text-neutral-500">
            Receive signed{" "}
            <code className="rounded bg-neutral-100 px-1.5 py-0.5 text-xs text-neutral-800">
              x-papergen-signature
            </code>{" "}
            HMAC-SHA256 events when papers are generated or deleted.
          </p>
        </div>

        <form onSubmit={handleCreate} className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/webhooks/papergen"
              required
              className="flex-1 rounded-lg border border-neutral-200 px-3.5 py-2.5 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600"
            />
            <button
              type="submit"
              disabled={creating || !url.trim() || selectedEvents.length === 0}
              className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {creating ? "Registering..." : "Add Webhook"}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-neutral-700">
            {(["paper.generated", "paper.deleted"] as const).map((ev) => (
              <label key={ev} className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedEvents.includes(ev)}
                  onChange={() => toggleEvent(ev)}
                  className="h-3.5 w-3.5 rounded border-neutral-300 text-indigo-600 focus:ring-indigo-600"
                />
                <span>{ev}</span>
              </label>
            ))}
          </div>
        </form>

        {newSecret && (
          <div className="space-y-1.5 rounded-xl border border-indigo-200 bg-indigo-50/60 p-4">
            <p className="text-xs font-medium text-indigo-900">
              Webhook signing secret (save this now):
            </p>
            <code className="block truncate rounded bg-white px-3 py-2 text-xs font-mono text-neutral-900 border border-indigo-200">
              {newSecret}
            </code>
          </div>
        )}

        {error && (
          <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        )}

        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-neutral-900">
            Registered Webhooks
          </h2>
          {loading ? (
            <p className="text-sm text-neutral-500">Loading webhooks...</p>
          ) : webhooks.length === 0 ? (
            <div className="rounded-xl border border-neutral-200 p-6 text-center text-sm text-neutral-500">
              No webhooks registered yet.
            </div>
          ) : (
            <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200">
              {webhooks.map((wh) => (
                <li
                  key={wh.id}
                  className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1 min-w-0">
                    <p className="truncate text-sm font-medium text-neutral-900">
                      {wh.url}
                    </p>
                    <p className="text-xs text-neutral-500">
                      {wh.events.join(", ")}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleTest(wh.id)}
                      className="rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
                    >
                      Test
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(wh.id)}
                      className="rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                    >
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-neutral-900">
            Delivery Logs
          </h2>
          {logs.length === 0 ? (
            <div className="rounded-xl border border-neutral-200 p-6 text-center text-sm text-neutral-500">
              No webhook deliveries logged yet.
            </div>
          ) : (
            <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200">
              {logs.map((log) => (
                <li
                  key={log.id}
                  className="flex items-center justify-between px-5 py-3 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`rounded-full px-2 py-0.5 font-medium ${
                        log.status_code && log.status_code >= 200 && log.status_code < 300
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-red-50 text-red-700"
                      }`}
                    >
                      {log.status_code || "ERR"}
                    </span>
                    <span className="font-medium text-neutral-800">
                      {log.event}
                    </span>
                  </div>
                  <span className="text-neutral-400">
                    {new Date(log.created_at).toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
