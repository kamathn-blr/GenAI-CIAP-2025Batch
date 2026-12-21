"use client";
import { useCallback, useEffect, useState } from "react";

type Entry = { id: string; title: string; content: string; category: string; published: boolean };

export default function KnowledgePage() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [editing, setEditing] = useState<Entry | null>(null);
  const [message, setMessage] = useState("");
  const [working, setWorking] = useState(false);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    try { const response = await fetch("/api/v1/admin/kb"); const data = await response.json(); if (!response.ok) throw new Error(data.error?.message ?? "Unable to load entries."); setEntries(data.data ?? []); }
    catch { setMessage("We could not load the knowledge base. Refresh the page or sign in as an administrator."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const fields = new FormData(form); const policyText = String(fields.get("policyText") ?? "");
    const title = String(fields.get("title") ?? "").trim(); const content = String(fields.get("content") ?? "").trim(); const category = String(fields.get("category") ?? "").trim();
    if (!editing && !policyText.trim() && (!title || !content || !category)) { setMessage("Enter a title, answer and category, or paste policy text to generate FAQs."); return; }
    const body = editing ? { title, content, category, published: fields.get("published") === "on" } : policyText.trim() ? { policyText: policyText.trim() } : { title, content, category };
    const url = editing ? `/api/v1/admin/kb/${editing.id}` : "/api/v1/admin/kb";
    setWorking(true);
    try {
      const response = await fetch(url, { method: editing ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); const result = await response.json();
      setMessage(response.ok ? "Knowledge base updated." : (result.error?.message ?? "Unable to save."));
      if (response.ok) { form.reset(); setEditing(null); await load(); }
    } catch { setMessage("We could not reach the knowledge base service. Please try again."); }
    finally { setWorking(false); }
  }
  async function remove(id: string) {
    if (!window.confirm("Delete this knowledge entry? This cannot be undone.")) return;
    setWorking(true);
    try { const response = await fetch(`/api/v1/admin/kb/${id}`, { method: "DELETE" }); const result = await response.json(); if (!response.ok) { setMessage(result.error?.message ?? "Unable to delete this entry."); return; } setMessage("Knowledge entry deleted."); await load(); }
    catch { setMessage("We could not reach the knowledge base service. Please try again."); }
    finally { setWorking(false); }
  }

  return <main className="mx-auto min-h-screen max-w-5xl px-5 py-10"><a href="/admin">← Dashboard</a><h1 className="mt-5 text-3xl font-semibold">Knowledge base</h1>
    <form key={editing?.id ?? "create"} onSubmit={submit} className="mt-6 grid gap-3 rounded-xl border bg-white p-5"><h2 className="font-semibold">{editing ? "Edit entry" : "Add an entry or generate FAQs from policy text"}</h2>
      <label>Title<input name="title" required={Boolean(editing)} defaultValue={editing?.title ?? ""} className="mt-1 block w-full rounded border p-2"/></label>
      <label>Answer/content<textarea name="content" rows={3} required={Boolean(editing)} defaultValue={editing?.content ?? ""} className="mt-1 block w-full rounded border p-2"/></label>
      <label>Category<input name="category" required={Boolean(editing)} defaultValue={editing?.category ?? ""} className="mt-1 block w-full rounded border p-2"/></label>
      {editing ? <label className="flex items-center gap-2"><input type="checkbox" name="published" defaultChecked={editing.published}/> Published</label> : <><p className="text-center text-xs text-slate-500">or paste policy text for Gemini FAQ generation</p><label>Policy text<textarea name="policyText" rows={5} className="mt-1 block w-full rounded border p-2"/></label></>}
      <div className="flex gap-3"><button disabled={working} className="rounded bg-emerald-900 px-4 py-2 text-white disabled:opacity-50">{working ? "Saving…" : editing ? "Save changes" : "Save / generate FAQs"}</button>{editing && <button type="button" onClick={() => { setEditing(null); setMessage(""); }} className="rounded border px-4 py-2">Cancel</button>}</div>{message && <p role="status" aria-live="polite">{message}</p>}
    </form>
    {loading && <p className="mt-6 text-sm text-slate-600" role="status">Loading entries…</p>}{!loading && entries.length === 0 && <p className="mt-6 text-slate-600">No knowledge entries yet.</p>}
    <div className="mt-6 space-y-3">{entries.map((entry) => <article key={entry.id} className="flex justify-between gap-5 rounded-lg border bg-white p-4"><div><strong>{entry.title}</strong><p className="mt-1 text-sm text-slate-600">{entry.category} · {entry.published ? "Published" : "Draft"}</p><p className="mt-2 text-sm">{entry.content}</p></div><div className="flex shrink-0 gap-3"><button type="button" disabled={working} className="text-emerald-800 disabled:opacity-50" onClick={() => { setEditing(entry); setMessage(""); }}>Edit</button><button type="button" disabled={working} className="text-red-700 disabled:opacity-50" onClick={() => void remove(entry.id)}>Delete</button></div></article>)}</div>
  </main>;
}
