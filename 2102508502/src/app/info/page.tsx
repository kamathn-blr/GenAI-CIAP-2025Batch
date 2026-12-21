"use client";

import { useEffect, useMemo, useState } from "react";

type Info = {
  departments: Array<{ id: string; name: string; description: string; programs: Array<{ name: string; annualFee: number; duration: string }> }>;
  calendar: Array<{ title: string; startsAt: string; description: string }>;
  contacts: Array<{ office: string; email: string; phone: string | null }>;
  faqs: Array<{ id: string; title: string; content: string; category: string }>;
};

const sampleUniversities = [
  { name: "Bharat Demo University", city: "New Delhi", type: "Sample public university", programs: "Computer Science, Commerce, Psychology", fee: 68000 },
  { name: "Western India Demo Institute", city: "Pune, Maharashtra", type: "Sample technical institute", programs: "Engineering, Data Science, Design", fee: 112000 },
  { name: "Southern Coast Demo University", city: "Chennai, Tamil Nadu", type: "Sample private university", programs: "Business, Law, Life Sciences", fee: 145000 },
  { name: "Eastern Valley Demo College", city: "Kolkata, West Bengal", type: "Sample arts and sciences college", programs: "Humanities, Economics, Mathematics", fee: 54000 },
  { name: "Deccan Demo University", city: "Hyderabad, Telangana", type: "Sample multidisciplinary university", programs: "Medicine, Computing, Public Policy", fee: 98000 },
  { name: "Himalayan Demo Institute", city: "Dehradun, Uttarakhand", type: "Sample research institute", programs: "Environmental Science, Agriculture, Tourism", fee: 76000 },
];

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

export default function InfoPage() {
  const [info, setInfo] = useState<Info>({ departments: [], calendar: [], contacts: [], faqs: [] });
  const [q, setQ] = useState("");

  useEffect(() => {
    let active = true;
    void Promise.all(["departments", "calendar", "contacts", "faqs"].map(async (key) => {
      const response = await fetch(`/api/info/${key}`);
      return [key, await response.json()] as const;
    })).then((parts) => {
      if (!active) return;
      const next: Record<string, unknown> = {};
      for (const [key, value] of parts) next[key] = value.data ?? [];
      setInfo(next as Info);
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  const query = q.trim().toLowerCase();
  const universities = useMemo(() => sampleUniversities.filter((university) =>
    `${university.name} ${university.city} ${university.type} ${university.programs}`.toLowerCase().includes(query)), [query]);
  const departments = info.departments.filter((department) => `${department.name} ${department.description} ${department.programs.map((program) => program.name).join(" ")}`.toLowerCase().includes(query));
  const campus = info.faqs.filter((entry) => ["Housing", "Library", "Placements", "Scholarships"].includes(entry.category) && `${entry.title} ${entry.content}`.toLowerCase().includes(query));
  const calendar = info.calendar.filter((event) => `${event.title} ${event.description}`.toLowerCase().includes(query));
  const contacts = info.contacts.filter((contact) => `${contact.office} ${contact.email}`.toLowerCase().includes(query));
  const hasResults = universities.length + departments.length + campus.length + calendar.length + contacts.length > 0;

  return <main className="mx-auto min-h-screen max-w-6xl px-5 py-10">
    <a href="/" className="text-sm text-emerald-800">← Bharat University Guide</a>
    <h1 className="mt-5 text-4xl font-semibold">Indian university directory</h1>
    <p className="mt-2 text-slate-600">Explore sample institutions and indicative fees in Indian rupees.</p>
    <label className="mt-6 block">Search<input value={q} onChange={(event) => setQ(event.target.value)} className="mt-1 block w-full rounded border bg-white px-3 py-2" placeholder="Search universities, cities, programs or departments" /></label>
    {q && <div className="mt-2 flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-slate-600">Showing matches for “{q}”.</p><button type="button" onClick={() => setQ("")} className="text-sm font-medium text-emerald-800 underline">Clear search</button></div>}
    {q && !hasResults && <p className="mt-5 rounded-lg bg-white p-4 text-slate-600" role="status">No matches found. Try a university, city, program, service or contact name.</p>}

    <section className="mt-10">
      <div className="flex flex-wrap items-end justify-between gap-2"><div><h2 className="text-2xl font-semibold">Sample universities</h2><p className="mt-1 text-sm text-slate-600">These fictional entries are demo data, not real or accredited institutions.</p></div><span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">DEMO DATA</span></div>
      <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">{universities.map((university) => <article key={university.name} className="rounded-xl border bg-white p-5"><p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">{university.type}</p><h3 className="mt-2 text-lg font-semibold">{university.name}</h3><p className="mt-1 text-sm text-slate-600">{university.city}</p><p className="mt-3 text-sm"><span className="font-medium">Sample programs:</span> {university.programs}</p><p className="mt-3 text-sm"><span className="font-medium">Illustrative annual fee:</span> {inr.format(university.fee)}</p></article>)}</div>
    </section>

    <section className="mt-12"><h2 className="text-2xl font-semibold">Sample departments and programs</h2><p className="mt-1 text-sm text-slate-600">Program and fee values are illustrative demo data. Confirm actual fees with the university.</p><div className="mt-4 grid gap-4 md:grid-cols-2">{departments.map((department) => <article key={department.id} className="rounded-xl border bg-white p-5"><h3 className="text-lg font-semibold">{department.name}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{department.description}</p><ul className="mt-3 divide-y">{department.programs.map((program) => <li key={program.name} className="flex justify-between gap-3 py-2 text-sm"><span>{program.name} <small className="text-slate-500">· {program.duration}</small></span><span>{inr.format(program.annualFee)}/yr</span></li>)}</ul></article>)}</div></section>

    <section className="mt-12"><h2 className="text-2xl font-semibold">Student life and services</h2><div className="mt-4 grid gap-4 md:grid-cols-2">{campus.map((entry) => <article key={entry.id} className="rounded-xl border bg-white p-5"><p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">{entry.category}</p><h3 className="mt-2 font-semibold">{entry.title}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{entry.content}</p></article>)}</div></section>

    <div className="mt-12 grid gap-10 md:grid-cols-2"><section><h2 className="text-2xl font-semibold">Academic calendar</h2><div className="mt-3 space-y-3">{calendar.map((event) => <article key={event.title} className="rounded-lg bg-white p-4"><strong>{event.title}</strong><p className="text-sm text-slate-600">{new Date(event.startsAt).toLocaleDateString("en-IN")}</p></article>)}</div></section><section><h2 className="text-2xl font-semibold">Student support contacts</h2><div className="mt-3 grid gap-3">{contacts.map((contact) => <article key={contact.office} className="rounded-lg bg-white p-4"><strong>{contact.office}</strong><p className="text-sm"><a className="text-emerald-800" href={`mailto:${contact.email}`}>{contact.email}</a>{contact.phone && ` · ${contact.phone}`}</p></article>)}</div></section></div>
  </main>;
}
