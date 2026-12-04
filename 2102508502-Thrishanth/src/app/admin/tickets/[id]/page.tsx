"use client";

import { useEffect, useState } from "react";

type Ticket = { id: string; subject: string; description: string; category: string; priority: string; status: string; summary?: string; sentiment?: string; suggestedReply?: string; response?: string | null; aiTriageStatus: string };
const transitions: Record<string, string[]> = { OPEN: ["IN_PROGRESS"], IN_PROGRESS: ["OPEN", "RESOLVED"], RESOLVED: ["IN_PROGRESS", "CLOSED"], CLOSED: [] };

export default function TicketDetail({ params }: { params: Promise<{ id: string }> }) {
  const [id, setId] = useState("");
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [message, setMessage] = useState("");
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [drafting, setDrafting] = useState(false);

  useEffect(() => {
    let active = true;
    void params.then(({ id: ticketId }) => {
      if (!active) return;
      setId(ticketId);
      return fetch(`/api/v1/tickets/${ticketId}`).then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error?.message ?? "Unable to load this request.");
        if (active) setTicket(result.data ?? null);
      });
    }).catch(() => { if (active) setLoadError("We could not load this request. Return to Tickets and try again."); });
    return () => { active = false; };
  }, [params]);

  async function save(fields: object) {
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch(`/api/v1/tickets/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(fields) });
      const result = await response.json();
      if (response.ok) { setTicket(result.data); setMessage("Ticket updated."); }
      else setMessage(result.error?.message ?? "Update failed. Please try again.");
    } catch {
      setMessage("We could not reach the ticket service. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function draft() {
    setDrafting(true);
    setMessage("");
    try {
      const response = await fetch(`/api/v1/tickets/${id}/draft-reply`, { method: "POST" });
      const result = await response.json();
      if (response.ok) {
        setTicket((previous) => previous ? { ...previous, response: result.data.draft } : previous);
        setMessage("Draft ready. Review it, then save the response.");
      } else setMessage(result.error?.message ?? "Draft failed. Please try again.");
    } catch {
      setMessage("We could not reach Gemini. Please try again.");
    } finally {
      setDrafting(false);
    }
  }

  if (loadError) return <main className="mx-auto max-w-3xl px-5 py-10"><a href="/admin/tickets">← Tickets</a><p className="mt-5 text-red-700" role="alert">{loadError}</p></main>;
  if (!ticket) return <main className="mx-auto max-w-3xl px-5 py-10" role="status">Loading request…</main>;

  return (
    <main className="mx-auto min-h-screen max-w-3xl px-5 py-10">
      <a href="/admin/tickets">← Tickets</a>
      <h1 className="mt-5 text-3xl font-semibold">{ticket.subject}</h1>
      <p className="mt-4 whitespace-pre-wrap rounded-lg bg-white p-5">{ticket.description}</p>
      <section className="mt-5 rounded-lg border bg-white p-5">
        <div className="flex justify-between gap-3"><h2 className="font-semibold">AI triage</h2><span className="text-sm text-slate-500">{ticket.aiTriageStatus}</span></div>
        <p className="mt-2">{ticket.summary ?? "Triage pending"} · {ticket.category} · {ticket.priority} · {ticket.sentiment ?? ""}</p>
        <p className="mt-2 text-sm text-slate-600">Suggested reply: {ticket.suggestedReply ?? "Not available"}</p>
      </section>
      <label className="mt-5 block">Status<select disabled={saving} value={ticket.status} onChange={(event) => void save({ status: event.target.value })} className="mt-1 block rounded border bg-white p-2 disabled:opacity-60"><option value={ticket.status}>{ticket.status.replaceAll("_", " ")}</option>{(transitions[ticket.status] ?? []).map((status) => <option key={status}>{status.replaceAll("_", " ")}</option>)}</select></label>
      <label className="mt-5 block">Response<textarea value={ticket.response ?? ""} onChange={(event) => setTicket({ ...ticket, response: event.target.value })} rows={5} className="mt-1 block w-full rounded border bg-white p-3" placeholder="Write a response for the student…" /></label>
      <div className="mt-3 flex flex-wrap gap-3"><button type="button" disabled={drafting || saving} onClick={() => void draft()} className="rounded border px-4 py-2 disabled:opacity-50">{drafting ? "Drafting…" : "Draft reply with AI"}</button><button type="button" disabled={saving || drafting} onClick={() => void save({ response: ticket.response })} className="rounded bg-emerald-900 px-4 py-2 text-white disabled:opacity-50">{saving ? "Saving…" : "Save response"}</button></div>
      {message && <p role="status" aria-live="polite" className="mt-3 text-sm text-emerald-800">{message}</p>}
    </main>
  );
}
