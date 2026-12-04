"use client";

import { useCallback, useEffect, useState } from "react";

type Ticket = { id: string; subject: string; status: string; response: string | null };

export default function SupportPage() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [message, setMessage] = useState("");
  const [listError, setListError] = useState("");
  const [loadingTickets, setLoadingTickets] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const refresh = useCallback(async () => {
    setLoadingTickets(true);
    try {
      const response = await fetch("/api/v1/tickets");
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "Unable to load support requests.");
      setTickets(result.data ?? []);
      setListError("");
    } catch {
      setListError("We could not load your requests. Please refresh the page to try again.");
    } finally {
      setLoadingTickets(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setMessage("");
    setSubmitting(true);
    try {
      const response = await fetch("/api/v1/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject: fields.get("subject"), description: fields.get("description"), category: fields.get("category") }),
      });
      const result = await response.json();
      if (!response.ok) {
        setMessage(result.error?.message ?? "We could not submit your request. Please try again.");
        return;
      }
      form.reset();
      setMessage("Support request submitted.");
      await refresh();
    } catch {
      setMessage("We could not reach the support service. Your request may not have been submitted; please check My requests before trying again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto min-h-screen max-w-4xl px-5 py-10">
      <a href="/" className="text-sm text-emerald-800">← Northstar University</a>
      <h1 className="mt-5 text-3xl font-semibold">Student support</h1>
      <p className="mt-2 text-slate-600">Tell us what you need help with. You can follow replies under My requests.</p>
      <form onSubmit={submit} className="mt-6 grid gap-4 rounded-xl border bg-white p-6">
        <label>Subject<input required name="subject" maxLength={160} className="mt-1 block w-full rounded border px-3 py-2" /></label>
        <label>Category<select name="category" className="mt-1 block w-full rounded border px-3 py-2">{["GENERAL", "ACADEMIC", "FEES", "HOSTEL", "IT", "EXAMINATION"].map((category) => <option key={category} value={category}>{category.replaceAll("_", " ").toLowerCase().replace(/^./, (letter) => letter.toUpperCase())}</option>)}</select></label>
        <label>How can we help?<textarea required name="description" maxLength={5000} rows={5} className="mt-1 block w-full rounded border px-3 py-2" /></label>
        <button disabled={submitting} className="justify-self-start rounded-lg bg-emerald-900 px-5 py-3 font-medium text-white hover:bg-emerald-800 disabled:cursor-wait disabled:opacity-60">{submitting ? "Submitting…" : "Submit request"}</button>
        {message && <p role="status" aria-live="polite" className="text-sm">{message}</p>}
      </form>
      <section className="mt-10" aria-labelledby="requests-heading">
        <h2 id="requests-heading" className="text-xl font-semibold">My requests</h2>
        {loadingTickets && <p className="mt-3 text-sm text-slate-600" role="status">Loading your requests…</p>}
        {listError && <p className="mt-3 text-sm text-red-700" role="alert">{listError}</p>}
        {!loadingTickets && !listError && tickets.length === 0 && <p className="mt-3 text-slate-600">No requests yet. Submit the form above and your requests will appear here.</p>}
        <div className="mt-3 space-y-3">{tickets.map((ticket) => <article key={ticket.id} className="rounded-lg border bg-white p-4"><div className="flex flex-wrap justify-between gap-3"><strong>{ticket.subject}</strong><span className="text-sm">{ticket.status.replaceAll("_", " ").toLowerCase()}</span></div>{ticket.response && <p className="mt-2 text-sm text-slate-600">{ticket.response}</p>}</article>)}</div>
      </section>
    </main>
  );
}
