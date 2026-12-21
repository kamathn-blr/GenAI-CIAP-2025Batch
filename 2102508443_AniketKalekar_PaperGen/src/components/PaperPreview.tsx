"use client";

import { useState, useRef } from "react";
import { downloadPaperPdf } from "@/lib/pdf";
import { formatDistributionSummary, type MarksEntry } from "@/lib/marksValidation";
import { MathText } from "@/components/MathText";

export interface TopicChip {
  topic: string;
  importance: number;
}

export interface QuestionItem {
  text: string;
  marks: number;
  type: "mcq" | "short" | "long";
  options?: string[];
  answer: string;
}

export interface SectionItem {
  title: string;
  questions: QuestionItem[];
}

export interface PaperData {
  id?: string;
  title: string;
  topics: TopicChip[];
  questions: SectionItem[];
  config?: {
    totalMarks?: number;
    difficulty?: string;
    distribution?: MarksEntry[];
  };
  created_at?: string;
}

function Spinner() {
  return (
    <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
    </svg>
  );
}

export function PaperPreview({
  paper,
  onGenerateAgain,
}: {
  paper: PaperData;
  onGenerateAgain?: () => void;
}) {
  const [showAnswers, setShowAnswers] = useState(false);
  const [includeAnswerKey, setIncludeAnswerKey] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const paperRef = useRef<HTMLDivElement>(null);

  async function handleDownload() {
    setDownloading(true);
    try {
      downloadPaperPdf(paper, { includeAnswerKey });
    } finally {
      setDownloading(false);
    }
  }

  const totalMarks = paper.config?.totalMarks;
  const difficulty = paper.config?.difficulty;
  const distSummary = formatDistributionSummary(paper.config?.distribution);
  const dateStr = paper.created_at
    ? new Date(paper.created_at).toLocaleDateString(undefined, {
        year: "numeric", month: "short", day: "numeric",
      })
    : "";

  return (
    <div className="space-y-6">
      {/* Topic chips */}
      {paper.topics && paper.topics.length > 0 && (
        <div className="space-y-2 print:hidden">
          <p className="text-xs font-medium uppercase tracking-wider text-neutral-400">
            Detected Topics
          </p>
          <div className="flex flex-wrap gap-2">
            {paper.topics.map((item, idx) => (
              <span
                key={`${item.topic}-${idx}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-neutral-200 bg-neutral-50 px-3 py-1 text-xs font-medium text-neutral-700"
              >
                {item.topic}
                <span className="text-indigo-500 font-semibold">{item.importance}/10</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Exam sheet card */}
      <div
        ref={paperRef}
        className="rounded-xl border border-neutral-200 bg-white px-6 py-8 sm:px-10 print:border-0 print:px-0"
      >
        {/* Paper header */}
        <div className="border-b border-neutral-200 pb-5 text-center print:pb-4">
          <h2 className="text-xl font-bold tracking-tight text-neutral-900">
            {paper.title}
          </h2>
          <div className="mt-1.5 flex flex-wrap justify-center gap-3 text-xs text-neutral-500">
            {totalMarks && (
              <span>
                Total: <strong className="text-neutral-700">{totalMarks} marks</strong>
                {distSummary ? ` | ${distSummary}` : ""}
              </span>
            )}
            {difficulty && <span>Difficulty: <strong className="text-neutral-700 capitalize">{difficulty}</strong></span>}
            {dateStr && <span>{dateStr}</span>}
          </div>
          <p className="mt-2 text-xs italic text-neutral-400">
            Answer all questions. Marks are indicated on the right.
          </p>
        </div>

        {/* Sections */}
        <div className="mt-7 space-y-8">
          {paper.questions.map((section, sIdx) => (
            <div key={`${section.title}-${sIdx}`} className="space-y-4">
              <h3 className="border-b border-neutral-100 pb-1.5 text-xs font-bold uppercase tracking-widest text-neutral-500">
                {section.title}
              </h3>
              <ol className="space-y-5">
                {section.questions.map((q, qIdx) => (
                  <li key={qIdx}>
                    <div className="flex items-start gap-3">
                      <span className="shrink-0 w-5 text-right text-sm font-medium text-neutral-400">
                        {qIdx + 1}.
                      </span>
                      <div className="flex-1 space-y-2">
                        <div className="flex items-start justify-between gap-4">
                          <p className="text-sm leading-relaxed text-neutral-900">
                            <MathText text={q.text} />
                          </p>
                          <span className="shrink-0 rounded bg-neutral-100 px-1.5 py-0.5 text-[11px] font-medium text-neutral-500">
                            {q.marks}m
                          </span>
                        </div>

                        {q.type === "mcq" && q.options && q.options.length > 0 && (
                          <ul className="grid grid-cols-1 gap-1 sm:grid-cols-2 pl-1">
                            {q.options.map((opt, oIdx) => (
                              <li key={oIdx} className="text-sm text-neutral-700">
                                <span className="mr-1.5 font-medium text-neutral-400">
                                  {String.fromCharCode(65 + oIdx)}.
                                </span>
                                <MathText text={opt} />
                              </li>
                            ))}
                          </ul>
                        )}

                        {showAnswers && q.answer && (
                          <div className="rounded-lg bg-indigo-50 px-3 py-2 text-xs leading-relaxed text-indigo-900">
                            <span className="font-semibold text-indigo-600">Answer: </span>
                            <MathText text={q.answer} />
                          </div>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </div>

      {/* Sticky action bar */}
      <div className="sticky bottom-5 z-10 print:hidden">
        <div className="mx-auto flex flex-col gap-3 rounded-2xl border border-neutral-200 bg-white/95 px-4 py-3 shadow-lg backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-60"
            >
              {downloading ? <Spinner /> : (
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
              )}
              Download PDF
            </button>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50">
              <input
                type="checkbox"
                checked={includeAnswerKey}
                onChange={(e) => setIncludeAnswerKey(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-neutral-300 text-indigo-600"
              />
              Answer key
            </label>

            <button
              type="button"
              onClick={() => setShowAnswers((p) => !p)}
              className="rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-50"
            >
              {showAnswers ? "Hide answers" : "Show answers"}
            </button>
          </div>

          {onGenerateAgain && (
            <button
              type="button"
              onClick={onGenerateAgain}
              className="text-sm font-medium text-indigo-600 hover:text-indigo-700 sm:shrink-0"
            >
              ← Generate again
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
