"use client";

import { useCallback, useEffect, useState } from "react";

type KeyRecord = { id: string; name: string; prefix: string; scopes: string[]; createdAt: string; lastUsedAt: string | null; revokedAt: string | null };
const availableScopes = ["chat:write", "kb:read", "tickets:write", "tickets:read", "webhooks:manage"];

export default function ApiKeysPage() {
  const [keys, setKeys] = useState<KeyRecord[]>([]);
  const [once, setOnce] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/v1/api-keys");
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "Unable to load API keys.");
      setKeys(result.data ?? []);
    } catch {
      setMessage("We could not load API keys. Refresh the page or sign in with an administrator account.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const scopes = fields.getAll("scopes");
    if (!scopes.length) {
      setMessage("Choose at least one permission scope.");
      return;
    }
    setWorking(true);
    setMessage("");
    try {
      const response = await fetch("/api/v1/api-keys", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: fields.get("name"), scopes }) });
      const result = await response.json();
      if (!response.ok) {
        setMessage(result.error?.message ?? "Unable to create the API key.");
        return;
      }
      setOnce(result.data.key);
      setMessage("Copy the key now. It will not be shown again.");
      form.reset();
      await load();
    } catch {
      setMessage("We could not reach the API key service. Please try again.");
    } finally {
      setWorking(false);
    }
  }

  async function copyKey() {
    try {
      await navigator.clipboard.writeText(once);
      setMessage("API key copied to the clipboard.");
    } catch {
      setMessage("Copy was blocked by the browser. Select the key text and copy it manually.");
    }
  }

  async function revoke(id: string) {
    if (!window.confirm("Revoke this API key? Applications using it will stop authenticating.")) return;
    setWorking(true);
    setMessage("");
    try {
      const response = await fetch(`/api/v1/api-keys/${id}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) {
        setMessage(result.error?.message ?? "Unable to revoke this key.");
        return;
      }
      setMessage("API key revoked.");
      await load();
    } catch {
      setMessage("We could not reach the API key service. Please try again.");
    } finally {
      setWorking(false);
    }
  }

  return (
    <main className="mx-auto min-h-screen max-w-5xl px-5 py-10">
      <a href="/admin">← Dashboard</a>
      <h1 className="mt-5 text-3xl font-semibold">API keys</h1>
      <form onSubmit={create} className="mt-6 rounded-xl border bg-white p-5">
        <label className="block text-sm font-medium">Key name<input required minLength={2} maxLength={80} name="name" className="mt-1 block w-full rounded border p-2" placeholder="e.g. Student portal integration" /></label>
        <fieldset className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm"><legend className="mb-2 font-medium">Permissions</legend>{availableScopes.map((scope) => <label key={scope} className="flex items-center gap-2"><input type="checkbox" name="scopes" value={scope} />{scope}</label>)}</fieldset>
        <button disabled={working} className="mt-4 rounded-lg bg-emerald-900 px-4 py-2 font-medium text-white disabled:opacity-50">{working ? "Working…" : "Create API key"}</button>
        {message && <p className="mt-3 text-sm" role="status" aria-live="polite">{message}</p>}
        {once && <div className="mt-2 rounded bg-amber-50 p-3"><p className="break-all font-mono text-sm">{once}</p><button type="button" onClick={() => void copyKey()} className="mt-2 rounded border border-amber-900/20 px-3 py-1.5 text-sm font-medium">Copy key</button></div>}
      </form>
      {loading && <p className="mt-5 text-sm text-slate-600" role="status">Loading API keys…</p>}
      {!loading && keys.length === 0 && <p className="mt-5 text-slate-600">No API keys yet.</p>}
      <div className="mt-6 space-y-3">{keys.map((key) => <article key={key.id} className="flex flex-wrap items-center justify-between gap-4 rounded-lg border bg-white p-4"><div><strong>{key.name}</strong><p className="font-mono text-sm">ciap_live_{key.prefix}_••••••••</p><p className="text-xs text-slate-600">{key.scopes.join(", ")} · last used: {key.lastUsedAt ? new Date(key.lastUsedAt).toLocaleString() : "never"}</p></div>{key.revokedAt ? <span>Revoked</span> : <button type="button" disabled={working} className="text-red-700 disabled:opacity-50" onClick={() => void revoke(key.id)}>Revoke</button>}</article>)}</div>
    </main>
  );
}
