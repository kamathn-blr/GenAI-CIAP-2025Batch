"use client";

import { useState, useRef, useCallback } from "react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { PaperPreview, type PaperData } from "@/components/PaperPreview";
import {
  AVAILABLE_MARKS,
  TOTAL_MARKS_PRESETS,
  autoFill,
  calcAllocated,
  canIncrement,
  suggestDistribution,
  validateDistribution,
  type MarksEntry,
} from "@/lib/marksValidation";
import {
  ACCEPT_ATTRIBUTE,
  EXTRACTION_CONCURRENCY,
  MAX_FILES,
  MAX_TOTAL_BYTES,
  MAX_TOTAL_MB,
  getExtension,
  isImageExtension,
  isSupportedExtension,
} from "@/lib/fileLimits";
import {
  MAX_OCR_PAGES,
  extractFileClientSide,
  type OcrBudget,
} from "@/lib/clientExtract";

const MAX_RECOMMENDED_CHARS = 10_000;

interface UploadedFileItem {
  id: string;
  file: File;
  status: "reading" | "done" | "failed" | "needs_ocr";
  text: string;
  progressLabel?: string;
  error?: string;
}

function fmt(n: number) {
  return n.toLocaleString();
}

function formatMb(bytes: number) {
  return (bytes / (1024 * 1024)).toFixed(1);
}

function FileTypeIcon({ filename }: { filename: string }) {
  const ext = getExtension(filename);
  const label = isImageExtension(ext)
    ? "IMG"
    : ext.replace(".", "").toUpperCase() || "FILE";
  return (
    <span className="inline-flex h-6 w-9 shrink-0 items-center justify-center rounded bg-neutral-100 text-[10px] font-semibold text-neutral-600">
      {label}
    </span>
  );
}

function mergeFileTexts(items: UploadedFileItem[]): string {
  return items
    .filter((item) => item.status === "done" && item.text.trim().length > 0)
    .map((item) => `=== ${item.file.name} ===\n${item.text.trim()}`)
    .join("\n\n");
}

export default function Home() {
  const [notes, setNotes] = useState("");
  const [totalMarks, setTotalMarks] = useState(50);
  const [isCustomMarks, setIsCustomMarks] = useState(false);
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">("medium");
  const [distribution, setDistribution] = useState<MarksEntry[]>(() =>
    suggestDistribution(50)
  );

  const [files, setFiles] = useState<UploadedFileItem[]>([]);
  const [generating, setGenerating] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [condensedNotice, setCondensedNotice] = useState<string | null>(null);
  const [paper, setPaper] = useState<PaperData | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);
  const chars = notes.length;
  const tokens = Math.round(chars / 4);
  const overLimit = chars > MAX_RECOMMENDED_CHARS;

  const totalBytes = files.reduce((s, f) => s + f.file.size, 0);
  const readingCount = files.filter((f) => f.status === "reading").length;
  const completedCount = files.filter((f) => f.status !== "reading").length;
  const extracting = readingCount > 0;
  const extractProgress =
    files.length > 0 ? Math.round((completedCount / files.length) * 100) : 0;

  const allocated = calcAllocated(distribution);
  const remaining = totalMarks - allocated;
  const distValidation = validateDistribution(distribution, totalMarks);
  const totalQuestions = distribution.reduce((s, d) => s + d.count, 0);
  const activeEntries = distribution.filter((d) => d.count > 0);
  const progressPct =
    totalMarks > 0 ? Math.min(100, Math.round((allocated / totalMarks) * 100)) : 0;

  function getCountForMark(m: number): number {
    return distribution.find((d) => d.marks === m)?.count ?? 0;
  }

  function updateMarkCount(m: number, delta: number) {
    setDistribution((prev) => {
      const current = prev.find((d) => d.marks === m)?.count ?? 0;
      const next = Math.max(0, current + delta);
      const filtered = prev.filter((d) => d.marks !== m);
      return next > 0
        ? [...filtered, { marks: m, count: next }].sort((a, b) => a.marks - b.marks)
        : filtered;
    });
  }

  function handleTotalMarksChange(newTotal: number, custom: boolean) {
    setIsCustomMarks(custom);
    const clamped = Math.max(10, Math.min(200, newTotal || 10));
    setTotalMarks(clamped);
    setDistribution(suggestDistribution(clamped));
  }

  function handleAutoFill() {
    const filled = autoFill(distribution, totalMarks);
    setDistribution(filled ?? suggestDistribution(totalMarks));
  }

  async function processFiles(incoming: File[]) {
    if (incoming.length === 0) return;
    setError(null);

    const accepted: UploadedFileItem[] = [];
    let currentCount = files.length;
    let currentBytes = totalBytes;
    let limitHit = false;
    const unsupportedNames: string[] = [];

    for (const file of incoming) {
      const ext = getExtension(file.name);
      if (!isSupportedExtension(ext)) {
        unsupportedNames.push(file.name);
        continue;
      }
      if (currentCount + 1 > MAX_FILES || currentBytes + file.size > MAX_TOTAL_BYTES) {
        limitHit = true;
        continue;
      }
      currentCount++;
      currentBytes += file.size;
      accepted.push({
        id: `${file.name}-${file.size}-${crypto.randomUUID()}`,
        file,
        status: "reading",
        text: "",
      });
    }

    if (limitHit) {
      setError(`You can add up to ${MAX_FILES} files (${MAX_TOTAL_MB} MB total).`);
    } else if (unsupportedNames.length > 0) {
      setError(`Unsupported file type: ${unsupportedNames.join(", ")}.`);
    }

    if (accepted.length === 0) return;

    setFiles((prev) => [...prev, ...accepted]);

    // Process with limited concurrency (3 at a time), sharing a 15-page OCR budget
    const ocrBudget: OcrBudget = { used: 0, max: MAX_OCR_PAGES, skipped: 0 };
    const queue = [...accepted];
    async function worker() {
      while (queue.length > 0) {
        const item = queue.shift();
        if (!item) break;
        try {
          const res = await extractFileClientSide(item.file, ocrBudget, (label) => {
            setFiles((prev) =>
              prev.map((f) =>
                f.id === item.id ? { ...f, progressLabel: label } : f
              )
            );
          });
          setFiles((prev) => {
            const next = prev.map((f) =>
              f.id === item.id
                ? { ...f, status: res.status, text: res.text, progressLabel: undefined }
                : f
            );
            setNotes(mergeFileTexts(next));
            return next;
          });
        } catch (err) {
          console.error(`[PaperGen] Failed to extract "${item.file.name}":`, err);
          const reason = err instanceof Error ? err.message : "Extraction failed.";
          setFiles((prev) =>
            prev.map((f) =>
              f.id === item.id
                ? { ...f, status: "failed", error: reason, progressLabel: undefined }
                : f
            )
          );
        }
      }
    }

    const workers = Array.from(
      { length: Math.min(EXTRACTION_CONCURRENCY, accepted.length) },
      () => worker()
    );
    await Promise.all(workers);

    if (ocrBudget.skipped > 0) {
      setError(
        `${ocrBudget.skipped} scanned page(s) or image(s) were skipped because the limit is ${MAX_OCR_PAGES} OCR pages per upload.`
      );
    }
  }

  function onFileInput(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []);
    if (picked.length > 0) processFiles(picked);
    e.target.value = "";
  }

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(true);
  }, []);
  const onDragLeave = useCallback(() => setDragging(false), []);
  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      const dropped = Array.from(e.dataTransfer.files ?? []);
      if (dropped.length > 0) processFiles(dropped);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [files, totalBytes]
  );

  function removeFile(id: string) {
    setFiles((prev) => {
      const next = prev.filter((f) => f.id !== id);
      setNotes(mergeFileTexts(next));
      return next;
    });
  }

  async function retryFile(id: string) {
    const target = files.find((f) => f.id === id);
    if (!target) return;

    setFiles((prev) =>
      prev.map((f) =>
        f.id === id
          ? { ...f, status: "reading", error: undefined, progressLabel: "Retrying…" }
          : f
      )
    );

    try {
      const ocrBudget: OcrBudget = { used: 0, max: MAX_OCR_PAGES, skipped: 0 };
      const res = await extractFileClientSide(target.file, ocrBudget, (label) => {
        setFiles((prev) =>
          prev.map((f) => (f.id === id ? { ...f, progressLabel: label } : f))
        );
      });
      setFiles((prev) => {
        const next = prev.map((f) =>
          f.id === id
            ? { ...f, status: res.status, text: res.text, progressLabel: undefined }
            : f
        );
        setNotes(mergeFileTexts(next));
        return next;
      });
    } catch (err) {
      console.error(`[PaperGen] Retry failed for "${target.file.name}":`, err);
      const reason = err instanceof Error ? err.message : "Extraction failed.";
      setFiles((prev) =>
        prev.map((f) =>
          f.id === id
            ? { ...f, status: "failed", error: reason, progressLabel: undefined }
            : f
        )
      );
    }
  }

  function clearAll() {
    setFiles([]);
    setNotes("");
    setError(null);
  }

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (!notes.trim()) {
      setError("Please paste or upload your study notes first.");
      return;
    }
    setGenerating(true);
    setError(null);
    setCondensedNotice(null);
    setPaper(null);
    try {
      const res = await fetch("/api/papers/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes, totalMarks, difficulty, distribution }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? "Failed to generate question paper.");
      setPaper(data.paper);
      setCondensedNotice(data.condensedNotice ?? null);
    } catch (err) {
      const raw = err instanceof Error ? err.message : "Something went wrong.";
      if (/token|too large|8000|TPM/i.test(raw))
        setError("Your notes are too long. Please shorten them and try again.");
      else if (/rate limit|429|too many/i.test(raw))
        setError("Too many requests — please wait a moment and try again.");
      else setError(raw);
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <Header />

      <main className="mx-auto w-full max-w-2xl flex-1 px-5 py-12 print:py-0">
        {!paper ? (
          <>
            <div className="mb-10 space-y-2 text-center">
              <h1 className="text-3xl font-semibold tracking-tight text-neutral-900 sm:text-4xl">
                Turn your notes into a question paper
              </h1>
              <p className="text-base text-neutral-500">
                Paste or upload your study notes and get a structured exam paper in seconds.
              </p>
            </div>

            <form onSubmit={handleGenerate} className="space-y-6 print:hidden">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <input
                      ref={fileRef}
                      type="file"
                      multiple
                      accept={ACCEPT_ATTRIBUTE}
                      className="hidden"
                      onChange={onFileInput}
                    />
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3.5 py-2 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50"
                    >
                      <svg
                        className="h-4 w-4"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                        />
                      </svg>
                      Add files
                    </button>

                    {(notes.length > 0 || files.length > 0) && (
                      <button
                        type="button"
                        onClick={clearAll}
                        className="px-2 py-1 text-sm text-neutral-400 hover:text-neutral-600"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  {files.length > 0 && (
                    <span className="text-xs text-neutral-400">
                      {files.length} / {MAX_FILES} files · {formatMb(totalBytes)} MB /{" "}
                      {MAX_TOTAL_MB} MB
                    </span>
                  )}
                </div>

                <textarea
                  rows={9}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Drag & drop PDF, DOCX, PPTX, XLSX, TXT, or MD files here — or paste your notes…"
                  onDragOver={onDragOver}
                  onDragLeave={onDragLeave}
                  onDrop={onDrop}
                  className={`w-full resize-y rounded-xl border p-4 text-sm leading-relaxed text-neutral-900 placeholder:text-neutral-400 outline-none transition-colors focus:ring-2 focus:ring-indigo-500 focus:ring-offset-1 ${
                    dragging
                      ? "border-dashed border-indigo-400 bg-indigo-50/40"
                      : "border-neutral-200 bg-white focus:border-indigo-400"
                  }`}
                />

                {chars > 0 && (
                  <p
                    className={`text-right text-xs ${
                      overLimit ? "font-medium text-amber-600" : "text-neutral-400"
                    }`}
                  >
                    {fmt(chars)} characters / ~{fmt(tokens)} tokens
                    {overLimit && " — notes will be condensed"}
                  </p>
                )}

                {extracting && (
                  <div className="space-y-1">
                    <div className="h-1 w-full overflow-hidden rounded-full bg-neutral-100">
                      <div
                        className="h-full bg-indigo-500 transition-all"
                        style={{ width: `${extractProgress}%` }}
                      />
                    </div>
                    <p className="text-xs text-neutral-400">
                      Reading files ({completedCount}/{files.length})…
                    </p>
                  </div>
                )}

                {files.length > 0 && (
                  <ul className="divide-y divide-neutral-100 rounded-xl border border-neutral-200">
                    {files.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <FileTypeIcon filename={item.file.name} />
                          <div className="min-w-0">
                            <p className="truncate font-medium text-neutral-800">
                              {item.file.name}
                            </p>
                            <p className="text-[11px] text-neutral-400">
                              {(item.file.size / 1024).toFixed(1)} KB
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2.5">
                          {item.status === "reading" && (
                            <span className="inline-flex items-center gap-1 text-indigo-600">
                              <svg
                                className="h-3.5 w-3.5 animate-spin"
                                viewBox="0 0 24 24"
                                fill="none"
                              >
                                <circle
                                  className="opacity-25"
                                  cx="12"
                                  cy="12"
                                  r="10"
                                  stroke="currentColor"
                                  strokeWidth="4"
                                />
                                <path
                                  className="opacity-75"
                                  fill="currentColor"
                                  d="M4 12a8 8 0 018-8v8z"
                                />
                              </svg>
                              {item.progressLabel || "Reading…"}
                            </span>
                          )}
                          {item.status === "done" && (
                            <span className="text-emerald-600">
                              {fmt(item.text.length)} chars
                            </span>
                          )}
                          {item.status === "needs_ocr" && (
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                              Waiting for OCR
                            </span>
                          )}
                          {item.status === "failed" && (
                            <span className="flex items-center gap-2">
                              <span
                                title={item.error}
                                className="max-w-[160px] truncate text-red-600"
                              >
                                {isImageExtension(getExtension(item.file.name))
                                  ? "Couldn't read this image"
                                  : item.error}
                              </span>
                              <button
                                type="button"
                                onClick={() => retryFile(item.id)}
                                className="font-medium text-indigo-600 hover:text-indigo-700"
                              >
                                Retry
                              </button>
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => removeFile(item.id)}
                            className="text-neutral-400 hover:text-neutral-700"
                            aria-label={`Remove ${item.file.name}`}
                          >
                            ✕
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Settings card */}
              <div className="space-y-5 rounded-xl border border-neutral-200 p-5">
                <p className="text-xs font-medium uppercase tracking-wider text-neutral-400">
                  Paper Settings
                </p>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5 sm:col-span-2">
                    <span className="block text-xs font-medium text-neutral-500">
                      Total Marks
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {TOTAL_MARKS_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => handleTotalMarksChange(preset, false)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                            !isCustomMarks && totalMarks === preset
                              ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                              : "border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50"
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => handleTotalMarksChange(totalMarks, true)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                          isCustomMarks
                            ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                            : "border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50"
                        }`}
                      >
                        Custom
                      </button>
                      {isCustomMarks && (
                        <input
                          type="number"
                          min={10}
                          max={200}
                          value={totalMarks}
                          onChange={(e) =>
                            handleTotalMarksChange(Number(e.target.value), true)
                          }
                          className="w-20 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs text-neutral-900 focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
                        />
                      )}
                    </div>
                  </div>

                  <label className="space-y-1.5">
                    <span className="block text-xs font-medium text-neutral-500">
                      Difficulty
                    </span>
                    <select
                      value={difficulty}
                      onChange={(e) =>
                        setDifficulty(e.target.value as typeof difficulty)
                      }
                      className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-sm text-neutral-900 focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
                    >
                      <option value="easy">Easy</option>
                      <option value="medium">Medium</option>
                      <option value="hard">Hard</option>
                    </select>
                  </label>
                </div>

                <div className="space-y-3 border-t border-neutral-100 pt-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-neutral-500">
                      Marks distribution
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleAutoFill}
                        className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
                      >
                        Auto-fill
                      </button>
                      <button
                        type="button"
                        onClick={() => setDistribution([])}
                        className="text-xs text-neutral-400 hover:text-neutral-600"
                      >
                        Reset
                      </button>
                    </div>
                  </div>

                  <div className="divide-y divide-neutral-100 rounded-lg border border-neutral-100">
                    {AVAILABLE_MARKS.map((m) => {
                      const count = getCountForMark(m);
                      const canAdd = canIncrement(distribution, m, totalMarks);
                      return (
                        <div
                          key={m}
                          className="flex items-center justify-between px-3 py-2 text-xs"
                        >
                          <span className="font-medium text-neutral-700">
                            {m}-mark {m === 1 ? "question" : "questions"}
                          </span>
                          <div className="flex items-center gap-3">
                            <span className="w-20 text-right font-mono text-neutral-400">
                              {count > 0 ? `${count} × ${m} = ${count * m}` : "—"}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={count === 0}
                                onClick={() => updateMarkCount(m, -1)}
                                className="flex h-6 w-6 items-center justify-center rounded border border-neutral-200 text-neutral-600 hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                −
                              </button>
                              <span className="w-6 text-center font-mono font-medium text-neutral-900">
                                {count}
                              </span>
                              <button
                                type="button"
                                disabled={!canAdd}
                                onClick={() => updateMarkCount(m, 1)}
                                className="flex h-6 w-6 items-center justify-center rounded border border-neutral-200 text-neutral-600 hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="space-y-1.5">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-100">
                      <div
                        className={`h-full transition-all ${
                          remaining === 0
                            ? "bg-emerald-500"
                            : remaining < 0
                              ? "bg-red-500"
                              : "bg-neutral-400"
                        }`}
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span
                        className={
                          remaining === 0
                            ? "font-medium text-emerald-600"
                            : remaining < 0
                              ? "font-medium text-red-600"
                              : "text-neutral-500"
                        }
                      >
                        Allocated {allocated} / {totalMarks} marks ·{" "}
                        {remaining >= 0
                          ? `${remaining} remaining`
                          : `${Math.abs(remaining)} over`}
                      </span>
                      {remaining > 0 && (
                        <span className="text-amber-600">
                          Add {remaining} more {remaining === 1 ? "mark" : "marks"} to continue
                        </span>
                      )}
                      {remaining < 0 && (
                        <span className="text-red-600">
                          Remove {Math.abs(remaining)}{" "}
                          {Math.abs(remaining) === 1 ? "mark" : "marks"}
                        </span>
                      )}
                    </div>
                  </div>

                  {activeEntries.length > 0 && (
                    <p className="text-xs text-neutral-500">
                      Paper will have {totalQuestions}{" "}
                      {totalQuestions === 1 ? "question" : "questions"}:{" "}
                      {activeEntries
                        .map(
                          (d) =>
                            `${d.count} × ${d.marks} ${d.marks === 1 ? "mark" : "marks"}`
                        )
                        .join(", ")}
                    </p>
                  )}
                </div>
              </div>

              {error && (
                <div className="flex items-start gap-3 rounded-xl border border-red-100 bg-red-50 px-4 py-3">
                  <span className="mt-0.5 text-red-500">⚠</span>
                  <p className="flex-1 text-sm text-red-700">{error}</p>
                  <button
                    type="button"
                    onClick={() => setError(null)}
                    className="text-red-400 hover:text-red-600"
                  >
                    ✕
                  </button>
                </div>
              )}

              {condensedNotice && (
                <p className="rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                  ⚠ {condensedNotice}
                </p>
              )}

              <button
                type="submit"
                disabled={
                  generating || extracting || !notes.trim() || !distValidation.valid
                }
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-55"
              >
                {generating ? (
                  <>
                    <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="4"
                      />
                      <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8v8z"
                      />
                    </svg>
                    Generating Paper…
                  </>
                ) : (
                  "Generate Question Paper"
                )}
              </button>
            </form>
          </>
        ) : (
          <PaperPreview
            paper={paper}
            onGenerateAgain={() => {
              setPaper(null);
              setCondensedNotice(null);
            }}
          />
        )}
      </main>

      <Footer />
    </div>
  );
}
