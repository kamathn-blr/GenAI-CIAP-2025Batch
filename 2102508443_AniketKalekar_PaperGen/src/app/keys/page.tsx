"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface ApiKeyRecord {
  id: string;
  name: string;
  key_prefix: string;
  is_active: boolean;
  created_at: string;
  last_used_at: string | null;
}

export default function ApiKeysPage() {
  const [keys, setKeys] = useState<ApiKeyRecord[]>([]);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newRawKey, setNewRawKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    async function loadKeys() {
      try {
        const res = await fetch("/api/keys");
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || "Failed to load keys.");
        if (!ignore) setKeys(data.keys ?? []);
      } catch (err) {
        if (!ignore) {
          setError(err instanceof Error ? err.message : "Failed to load keys.");
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    }
    loadKeys();
    return () => {
      ignore = true;
    };
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;

    setCreating(true);
    setError(null);
    setNewRawKey(null);
    setCopied(false);

    try {
      const res = await fetch("/api/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to create key.");

      setNewRawKey(data.rawKey);
      setKeys((prev) => [data.key, ...prev]);
      setName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create key.");
    } finally {
      setCreating(false);
    }
  }

  async function handleRevoke(id: string) {
    setError(null);
    try {
      const res = await fetch(`/api/keys/${id}`, { method: "PATCH" });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to revoke key.");
      setKeys((prev) => prev.map((k) => (k.id === id ? data.key : k)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to revoke key.");
    }
  }

  async function handleCopy() {
    if (!newRawKey) return;
    await navigator.clipboard.writeText(newRawKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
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
            API Keys
          </h1>
          <p className="text-sm text-neutral-500">
            Generate keys to authenticate requests via the{" "}
            <code className="rounded bg-neutral-100 px-1.5 py-0.5 text-xs text-neutral-800">
              x-api-key
            </code>{" "}
            header. Rate limited to 30 requests/minute per key.
          </p>
        </div>

        <form onSubmit={handleCreate} className="flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Key name (e.g. Production App)"
            className="flex-1 rounded-lg border border-neutral-200 px-3.5 py-2.5 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600"
          />
          <button
            type="submit"
            disabled={creating || !name.trim()}
            className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {creating ? "Generating..." : "Generate Key"}
          </button>
        </form>

        {newRawKey && (
          <div className="space-y-2 rounded-xl border border-indigo-200 bg-indigo-50/60 p-4">
            <p className="text-xs font-medium text-indigo-900">
              Copy your new API key now — it will not be shown again:
            </p>
            <div className="flex items-center justify-between gap-3 rounded-lg border border-indigo-200 bg-white px-3 py-2">
              <code className="truncate text-xs font-mono text-neutral-900">
                {newRawKey}
              </code>
              <button
                type="button"
                onClick={handleCopy}
                className="shrink-0 rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700"
              >
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
          </div>
        )}

        {error && (
          <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        )}

        {loading ? (
          <p className="text-sm text-neutral-500">Loading API keys...</p>
        ) : keys.length === 0 ? (
          <div className="rounded-xl border border-neutral-200 p-8 text-center text-sm text-neutral-500">
            No API keys created yet.
          </div>
        ) : (
          <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200">
            {keys.map((k) => (
              <li
                key={k.id}
                className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-neutral-900">
                      {k.name}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        k.is_active
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-neutral-100 text-neutral-500"
                      }`}
                    >
                      {k.is_active ? "Active" : "Revoked"}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-500">
                    <code>{k.key_prefix}...</code>
                    {" · "}
                    {k.last_used_at
                      ? `Last used ${new Date(k.last_used_at).toLocaleDateString()}`
                      : "Never used"}
                  </p>
                </div>

                {k.is_active && (
                  <button
                    type="button"
                    onClick={() => handleRevoke(k.id)}
                    className="self-start rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 sm:self-auto"
                  >
                    Revoke
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
