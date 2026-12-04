"use client";

import { useCallback, useEffect, useState } from "react";

type Hook = { id: string; url: string; events: string[]; active: boolean };
const availableEvents = ["ticket.created", "ticket.updated", "ticket.resolved", "ticket.triaged", "kb.updated", "webhook.test"];

export default function WebhooksPage() {
  const [hooks, setHooks] = useState<Hook[]>([]);
  const [message, setMessage] = useState("");
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [workingId, setWorkingId] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/v1/webhooks");
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "Unable to load webhooks.");
      setHooks(result.data ?? []);
      setLoadError("");
    } catch {
      setLoadError("We could not load webhooks. Refresh the page or sign in with an administrator account.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const selectedEvents = fields.getAll("events");
    if (!selectedEvents.length) {
      setMessage("Choose at least one event.");
      return;
    }
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/v1/webhooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: fields.get("url"), events: selectedEvents }),
      });
      const result = await response.json();
      if (!response.ok) {
        setMessage(result.error?.message ?? "Unable to add this subscription.");
        return;
      }
      setMessage(`Signing secret (copy now; it will not be shown again): ${result.data.secret}`);
      form.reset();
      await load();
    } catch {
      setMessage("We could not reach the webhook service. Check the subscription list before trying again.");
    } finally {
      setSaving(false);
    }
  }

  async function sendTest(id: string) {
    setWorkingId(id);
    setMessage("");
    try {
      const response = await fetch(`/api/v1/webhooks/${id}/test`, { method: "POST" });
      const result = await response.json();
      setMessage(response.ok ? "Test event sent." : (result.error?.message ?? "Test event failed."));
    } catch {
      setMessage("We could not reach the webhook service. Please try again.");
    } finally {
      setWorkingId("");
    }
  }

  async function deactivate(id: string) {
    setWorkingId(id);
    setMessage("");
    try {
      const response = await fetch(`/api/v1/webhooks/${id}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) {
        setMessage(result.error?.message ?? "Unable to deactivate this subscription.");
        return;
      }
      setMessage("Subscription deactivated.");
      await load();
    } catch {
      setMessage("We could not reach the webhook service. Please try again.");
    } finally {
      setWorkingId("");
    }
  }

  return (
    <main className="mx-auto min-h-screen max-w-5xl px-5 py-10">
      <a href="/admin">← Dashboard</a>
      <h1 className="mt-5 text-3xl font-semibold">Webhooks</h1>
      <p className="mt-2 text-slate-600">Choose one or more events. Keep the signing secret somewhere safe when it is shown.</p>
      <form onSubmit={create} className="mt-6 rounded-xl border bg-white p-5">
        <label className="block text-sm font-medium">Receiver URL<input required type="url" name="url" placeholder="https://example.com/webhooks" className="mt-1 w-full rounded border p-2" /></label>
        <fieldset className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm"><legend className="mb-2 font-medium">Events</legend>{availableEvents.map((eventName) => <label key={eventName} className="flex items-center gap-2"><input type="checkbox" name="events" value={eventName} />{eventName}</label>)}</fieldset>
        <button disabled={saving} className="mt-4 rounded-lg bg-emerald-900 px-4 py-2 font-medium text-white disabled:cursor-wait disabled:opacity-60">{saving ? "Adding…" : "Add subscription"}</button>
      </form>
      {message && <p className="mt-3 break-all text-sm" role="status" aria-live="polite">{message}</p>}
      {loadError && <p className="mt-4 text-sm text-red-700" role="alert">{loadError}</p>}
      {loading && <p className="mt-5 text-sm text-slate-600" role="status">Loading subscriptions…</p>}
      {!loading && !loadError && hooks.length === 0 && <p className="mt-5 text-slate-600">No webhook subscriptions yet.</p>}
      <div className="mt-6 space-y-3">{hooks.map((hook) => <article key={hook.id} className="flex flex-wrap justify-between gap-3 rounded-lg border bg-white p-4"><div className="min-w-0"><strong className="break-all">{hook.url}</strong><p className="text-sm text-slate-600">{hook.events.join(", ")} · {hook.active ? "Active" : "Inactive"}</p></div><div className="flex items-center gap-4"><a className="text-emerald-800 underline" href={`/admin/webhooks/${hook.id}/deliveries`}>Deliveries</a><button type="button" disabled={workingId === hook.id} onClick={() => void sendTest(hook.id)} className="text-emerald-800 disabled:opacity-50">{workingId === hook.id ? "Working…" : "Send test"}</button>{hook.active && <button type="button" disabled={workingId === hook.id} onClick={() => void deactivate(hook.id)} className="text-red-700 disabled:opacity-50">Deactivate</button>}</div></article>)}</div>
    </main>
  );
}
