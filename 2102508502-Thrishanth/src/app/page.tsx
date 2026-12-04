import { ChatWidget } from "@/components/chat-widget";
import Link from "next/link";

export default async function Home() {
  return (
    <main className="min-h-screen">
      <section className="mx-auto grid max-w-6xl gap-12 px-6 py-24 md:grid-cols-[1.2fr_.8fr] md:items-center"><div><p className="mb-4 text-sm font-semibold uppercase tracking-[.2em] text-emerald-700">India-focused student guide</p><h1 className="max-w-2xl text-5xl font-semibold leading-tight tracking-tight text-emerald-950 md:text-6xl">Find your path to an Indian university.</h1><p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">Explore official university recognition, entrance examinations and scholarship resources. Admission rules, dates and fees vary, so verify details with the institution and official portals.</p><div className="mt-9 flex flex-wrap gap-3"><Link className="rounded-md bg-emerald-900 px-5 py-3 font-medium text-white" href="/chat">Ask a question</Link><Link className="rounded-md border border-emerald-900/20 bg-white px-5 py-3 font-medium text-emerald-950" href="/info">Explore Indian universities</Link></div></div><aside className="rounded-xl border border-emerald-900/10 bg-white p-7 shadow-sm"><p className="text-sm font-semibold uppercase tracking-widest text-emerald-700">Official resources</p><ul className="mt-5 divide-y divide-slate-100">{[["CUET-UG and participating universities","https://cuet.nta.nic.in/universities/"],["Verify universities with UGC","https://www.ugc.gov.in/"],["National Scholarship Portal","https://scholarships.gov.in/Students"],["NTA examinations","https://www.nta.ac.in/"]].map(([label, href]) => <li key={label}><a className="flex justify-between py-4 font-medium" href={href} target="_blank" rel="noreferrer">{label}<span aria-hidden="true">↗</span></a></li>)}</ul></aside></section>
      <footer className="border-t border-emerald-950/10 bg-white py-6 text-center text-sm text-slate-500">Bharat University Guide · Verify current details with official sources</footer><ChatWidget />
    </main>
  );
}
