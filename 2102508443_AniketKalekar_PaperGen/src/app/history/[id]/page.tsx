"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { PaperPreview, type PaperData } from "@/components/PaperPreview";

export default function PaperDetailPage() {
  const params = useParams<{ id: string }>();
  const [paper, setPaper] = useState<PaperData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`/api/papers/${params.id}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error ?? "Paper not found.");
        setPaper(data.paper);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load paper.");
      } finally {
        setLoading(false);
      }
    }
    if (params.id) load();
  }, [params.id]);

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <Header />

      <main className="mx-auto w-full max-w-2xl flex-1 px-5 py-10">
        <Link
          href="/history"
          className="mb-6 inline-flex items-center gap-1.5 text-sm text-neutral-500 hover:text-neutral-900"
        >
          ← Back to History
        </Link>

        {loading && (
          <div className="flex items-center gap-2 text-sm text-neutral-500">
            <svg className="h-4 w-4 animate-spin text-indigo-500" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
            </svg>
            Loading…
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {paper && <PaperPreview paper={paper} />}
      </main>

      <Footer />
    </div>
  );
}
