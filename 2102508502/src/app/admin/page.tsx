"use client";
import { useEffect, useState } from "react";

type Ticket = { id: string; subject: string; category: string; priority: string; status: string; createdAt: string; user?: { name: string } };

export default function AdminPage() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  useEffect(() => { void fetch("/api/v1/tickets?limit=100").then((r) => r.json()).then((d) => setTickets(d.data ?? [])); }, []);
  const open = tickets.filter((ticket) => ticket.status === "OPEN" || ticket.status === "IN_PROGRESS").length;
  const resolved = tickets.filter((ticket) => ticket.status === "RESOLVED" || ticket.status === "CLOSED").length;
  const categories = ["ACADEMIC", "FEES", "HOSTEL", "IT", "EXAMINATION", "GENERAL"].map((name) => ({ name, count: tickets.filter((ticket) => ticket.category === name).length }));
  const priorities = ["URGENT", "HIGH", "MEDIUM", "LOW"].map((name) => ({ name, count: tickets.filter((ticket) => ticket.priority === name).length }));
  const scale = Math.max(1, ...categories.map((item) => item.count), ...priorities.map((item) => item.count));

  return <main className="mx-auto min-h-screen max-w-6xl px-5 py-10">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><a href="/" className="text-sm text-emerald-800">← Northstar University</a><h1 className="mt-4 text-4xl font-semibold">Support dashboard</h1><p className="mt-2 text-slate-600">Recent student requests and service activity.</p></div><nav className="flex flex-wrap gap-3 text-sm"><a href="/admin/tickets">Tickets</a><a href="/admin/kb">Knowledge base</a><a href="/admin/api-keys">API keys</a><a href="/admin/webhooks">Webhooks</a></nav></header>
    <div className="mt-8 grid gap-4 sm:grid-cols-3">{[["Open requests", open], ["Resolved or closed", resolved], ["Total requests", tickets.length]].map(([label, count]) => <div key={label} className="rounded-xl border bg-white p-5"><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-3xl font-semibold">{count}</p></div>)}</div>
    <section className="mt-8 grid gap-5 md:grid-cols-2">
      <article className="rounded-xl border bg-white p-5"><h2 className="font-semibold">Requests by category</h2><div className="mt-4 space-y-3">{categories.map((item) => <div key={item.name}><div className="flex justify-between text-sm"><span>{item.name}</span><span>{item.count}</span></div><div className="mt-1 h-2 rounded bg-slate-100" role="img" aria-label={`${item.name}: ${item.count} requests`}><div className="h-2 rounded bg-emerald-800" style={{ width: `${item.count / scale * 100}%` }}/></div></div>)}</div></article>
      <article className="rounded-xl border bg-white p-5"><h2 className="font-semibold">Requests by priority</h2><div className="mt-4 space-y-3">{priorities.map((item) => <div key={item.name}><div className="flex justify-between text-sm"><span>{item.name}</span><span>{item.count}</span></div><div className="mt-1 h-2 rounded bg-slate-100" role="img" aria-label={`${item.name}: ${item.count} requests`}><div className="h-2 rounded bg-amber-600" style={{ width: `${item.count / scale * 100}%` }}/></div></div>)}</div></article>
    </section>
    <h2 className="mt-10 text-2xl font-semibold">Recent requests</h2><div className="mt-4 overflow-x-auto rounded-xl border bg-white"><table className="w-full text-left text-sm"><thead className="bg-emerald-950 text-white"><tr>{["Subject", "Student", "Category", "Priority", "Status"].map((heading) => <th key={heading} className="p-3">{heading}</th>)}</tr></thead><tbody>{tickets.slice(0, 10).map((ticket) => <tr key={ticket.id} className="border-t"><td className="p-3"><a className="text-emerald-800 underline" href={`/admin/tickets/${ticket.id}`}>{ticket.subject}</a></td><td className="p-3">{ticket.user?.name}</td><td className="p-3">{ticket.category}</td><td className="p-3">{ticket.priority}</td><td className="p-3">{ticket.status}</td></tr>)}</tbody></table>{tickets.length === 0 && <p className="p-5 text-slate-600">No requests found.</p>}</div>
  </main>;
}
