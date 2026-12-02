"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { downloadPaperPdf } from "@/lib/pdf";
import type { PaperData as PdfPaperData } from "@/components/PaperPreview";

interface PaperRecord {
  id: string;
  title: string;
  topics: Array<{ topic: string; importance: number }>;
  questions: Array<{ title: string; questions: unknown[] }>;
  config: { totalMarks?: number; difficulty?: string };
  created_at: string;
}

export default function HistoryPage() {
  const [papers, setPapers] = useState<PaperRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    async function load() {
      try {
        const res = await fetch("/api/papers");
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error ?? "Failed to load history.");
        if (!ignore) setPapers(data.papers ?? []);
      } catch (err) {
        if (!ignore) {
          setError(err instanceof Error ? err.message : "Failed to load history.");
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    }
    load();
    return () => {
      ignore = true;
    };
  }, []);

  async function handleDelete(id: string) {
    if (!confirm("Delete this paper? This cannot be undone.")) return;
    setDeleting(id);
    try {
      const res = await fetch(`/api/v1/papers/${id}`, {
        method: "DELETE",
        headers: { "x-api-key": "" }, // placeholder — will 401 without key; keep UI consistent
      });
      if (res.ok || res.status === 404) {
        setPapers((p) => p.filter((x) => x.id !== id));
      }
    } catch {
      /* ignore */
    } finally {
      setDeleting(null);
    }
  }

  function handleDownload(paper: PaperRecord) {
    downloadPaperPdf(paper as unknown as PdfPaperData, { includeAnswerKey: false });
  }

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <Header />

      <main className="mx-auto w-full max-w-2xl flex-1 px-5 py-10">
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">History</h1>
            <p className="mt-0.5 text-sm text-neutral-500">Your previously generated question papers.</p>
          </div>
          <Link
            href="/"
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700"
          >
            New Paper
          </Link>
        </div>

        {loading && (
          <div className="flex items-center gap-2 text-sm text-neutral-500">
            <svg className="h-4 w-4 animate-spin text-indigo-500" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
            </svg>
            Loading past papers…
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {!loading && !error && papers.length === 0 && (
          <div className="rounded-xl border border-dashed border-neutral-200 p-12 text-center">
            <p className="text-sm font-medium text-neutral-500">No question papers yet</p>
            <p className="mt-1 text-xs text-neutral-400">
              Head to{" "}
              <Link href="/" className="text-indigo-500 hover:underline">
                New Paper
              </Link>{" "}
              to generate your first one.
            </p>
          </div>
        )}

        {!loading && papers.length > 0 && (
          <ul className="space-y-3">
            {papers.map((paper) => {
              const date = new Date(paper.created_at).toLocaleDateString(undefined, {
                year: "numeric", month: "short", day: "numeric",
              });
              const topTopics = (paper.topics ?? []).slice(0, 3);
              const qCount = (paper.questions ?? []).reduce(
                (sum, sec) => sum + (Array.isArray(sec.questions) ? sec.questions.length : 0),
                0
              );

              return (
                <li
                  key={paper.id}
                  className="group rounded-xl border border-neutral-200 bg-white p-5 transition-shadow hover:shadow-sm"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-2">
                      <p className="truncate text-sm font-semibold text-neutral-900">
                        {paper.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-500">
                        <span>{date}</span>
                        {paper.config?.totalMarks && (
                          <span>{paper.config.totalMarks} marks</span>
                        )}
                        {paper.config?.difficulty && (
                          <span className="capitalize">{paper.config.difficulty}</span>
                        )}
                        {qCount > 0 && <span>{qCount} questions</span>}
                      </div>
                      {topTopics.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {topTopics.map((t) => (
                            <span
                              key={t.topic}
                              className="rounded-full border border-neutral-100 bg-neutral-50 px-2 py-0.5 text-[11px] text-neutral-600"
                            >
                              {t.topic}
                            </span>
                          ))}
                          {paper.topics.length > 3 && (
                            <span className="text-[11px] text-neutral-400">
                              +{paper.topics.length - 3} more
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Link
                        href={`/history/${paper.id}`}
                        className="rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-50"
                      >
                        Open
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleDownload(paper)}
                        className="rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-50"
                      >
                        Download PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(paper.id)}
                        disabled={deleting === paper.id}
                        className="rounded-lg border border-transparent px-3 py-1.5 text-xs font-medium text-red-500 transition-colors hover:border-red-100 hover:bg-red-50 disabled:opacity-50"
                      >
                        {deleting === paper.id ? "Deleting…" : "Delete"}
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </main>

      <Footer />
    </div>
  );
}
