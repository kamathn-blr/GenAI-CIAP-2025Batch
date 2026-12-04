"use client";

import { useState } from "react";
import type { CodeExplanation, UIPrefs } from "@/lib/types";

type Tab = "overview" | "complexity" | "improvements" | "raw";

interface ResultTabsProps {
  result: CodeExplanation | null;
  loading: boolean;
  prefs: UIPrefs;
}

export default function ResultTabs({ result, loading, prefs }: ResultTabsProps) {
  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);

  const tabs: { id: Tab; label: string }[] = [
    { id: "overview", label: "Overview & Breakdown" },
    { id: "complexity", label: "Complexity & Concepts" },
    { id: "improvements", label: "Improvements" },
    { id: "raw", label: "Raw JSON" },
  ];

  const handleCopySummary = () => {
    if (!result?.summary) return;
    navigator.clipboard.writeText(result.summary);
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2000);
  };

  const handleCopyJson = () => {
    if (!result) return;
    navigator.clipboard.writeText(JSON.stringify(result, null, 2));
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 2000);
  };

  const paddingClass = prefs.spacing === "compact" ? "p-3 space-y-4" : "p-5 space-y-6";

  if (loading) {
    return <LoadingSkeleton prefs={prefs} />;
  }

  if (!result) {
    return (
      <div className="flex items-center justify-center h-full text-[var(--text-muted)]">
        <div className="text-center space-y-2.5 px-8 max-w-sm">
          <div className="w-10 h-10 mx-auto rounded border border-[var(--border-app)] bg-[var(--bg-surface)] flex items-center justify-center font-mono text-[var(--text-secondary)] text-sm">
            &lt;/&gt;
          </div>
          <p className="text-sm font-medium text-[var(--text-primary)]">
            No explanation yet
          </p>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Paste your code on the left, choose your depth, and click &quot;Explain Code&quot;.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-[var(--bg-app)] text-[var(--text-primary)] transition-colors">
      {/* ── Tab Bar (Responsive Horizontal Scroll) ───────── */}
      <div className="flex border-b border-[var(--border-app)] bg-[var(--bg-header)] px-2 shrink-0 overflow-x-auto no-scrollbar">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-3 sm:px-4 py-2.5 text-xs font-medium border-b-2 transition-colors font-mono whitespace-nowrap shrink-0 ${
              activeTab === tab.id
                ? "border-[var(--accent-color)] text-[var(--accent-color)] font-semibold"
                : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ── Tab Content ──────────────────────────────────── */}
      <div className={`flex-1 overflow-auto ${paddingClass}`}>
        {activeTab === "overview" && (
          <OverviewTab
            result={result}
            onCopySummary={handleCopySummary}
            copiedSummary={copiedSummary}
            prefs={prefs}
          />
        )}
        {activeTab === "complexity" && <ComplexityTab result={result} prefs={prefs} />}
        {activeTab === "improvements" && <ImprovementsTab result={result} prefs={prefs} />}
        {activeTab === "raw" && (
          <RawTab
            result={result}
            onCopyJson={handleCopyJson}
            copiedJson={copiedJson}
          />
        )}
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   Loading Skeleton
   ═══════════════════════════════════════════════════════════════════════ */

function LoadingSkeleton({ prefs }: { prefs: UIPrefs }) {
  const paddingClass = prefs.spacing === "compact" ? "p-3 space-y-4" : "p-5 space-y-6";

  return (
    <div className={`${paddingClass} animate-pulse`}>
      {/* Summary Skeleton */}
      <div className="bg-[var(--bg-card)] border border-[var(--border-app)] rounded-lg p-4 space-y-3">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-[var(--border-app)]" />
          <div className="h-3 w-20 bg-[var(--bg-surface)] rounded" />
        </div>
        <div className="space-y-2">
          <div className="h-3.5 bg-[var(--bg-surface)] rounded w-full" />
          <div className="h-3.5 bg-[var(--bg-surface)] rounded w-4/5" />
        </div>
      </div>

      {/* Breakdown Header */}
      <div className="flex items-center gap-2">
        <div className="w-2 h-2 rounded-full bg-[var(--border-app)]" />
        <div className="h-3 w-36 bg-[var(--bg-surface)] rounded" />
      </div>

      {/* Line Cards Skeleton */}
      <div className="space-y-3">
        {[1, 2, 3].map((n) => (
          <div
            key={n}
            className="border border-[var(--border-app)] rounded-lg overflow-hidden bg-[var(--bg-card)] space-y-2 p-3"
          >
            <div className="h-4 w-16 bg-[var(--bg-surface)] rounded" />
            <div className="h-8 bg-[var(--bg-code)] rounded border border-[var(--border-app)]" />
            <div className="h-3 bg-[var(--bg-surface)] rounded w-5/6" />
          </div>
        ))}
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   Overview & Breakdown Tab
   ═══════════════════════════════════════════════════════════════════════ */

function OverviewTab({
  result,
  onCopySummary,
  copiedSummary,
  prefs,
}: {
  result: CodeExplanation;
  onCopySummary: () => void;
  copiedSummary: boolean;
  prefs: UIPrefs;
}) {
  const explanationFont =
    prefs.fontSize === "large"
      ? "text-base"
      : prefs.fontSize === "medium"
      ? "text-sm"
      : "text-xs";

  const codeFont =
    prefs.fontSize === "large"
      ? "text-base"
      : prefs.fontSize === "medium"
      ? "text-sm"
      : "text-xs";

  return (
    <div className="space-y-6">
      {/* ── Summary Elevated Card ────────────────────────────── */}
      <section className="bg-[var(--bg-card)] border border-[var(--border-app)] rounded-lg p-4 space-y-2 relative group shadow-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-color)]" />
            <h3 className="text-xs font-semibold tracking-wider uppercase text-[var(--text-secondary)] font-mono">
              Summary
            </h3>
          </div>
          <button
            onClick={onCopySummary}
            className="text-[11px] font-mono text-[var(--text-secondary)] hover:text-[var(--text-primary)] px-2 py-0.5 rounded border border-[var(--border-app)] hover:bg-[var(--bg-surface)] transition-colors"
          >
            {copiedSummary ? "Copied!" : "Copy Summary"}
          </button>
        </div>
        <p className={`${explanationFont} text-[var(--text-primary)] leading-relaxed font-normal`}>
          {result.summary}
        </p>
      </section>

      {/* ── Line-by-Line Breakdown ──────────────────────────── */}
      <section>
        <div className="flex items-center gap-2 mb-3">
          <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-color)]" />
          <h3 className="text-xs font-semibold tracking-wider uppercase text-[var(--text-secondary)] font-mono">
            Line-by-Line Breakdown
          </h3>
        </div>

        <div className="space-y-3">
          {result.lineByLine.map((item, i) => (
            <div
              key={i}
              className="border border-[var(--border-app)] rounded-lg overflow-hidden bg-[var(--bg-card)] shadow-xs"
            >
              {/* Header with clean monospace pill badge */}
              <div className="bg-[var(--bg-surface)] px-3.5 py-2 border-b border-[var(--border-app)] flex items-center justify-between">
                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-mono font-medium bg-[var(--bg-app)] text-[var(--text-primary)] border border-[var(--border-app)]">
                  {item.lines}
                </span>
              </div>

              {/* Code snippet block - only rendered if codeSnippet is present */}
              {item.codeSnippet && item.codeSnippet.trim().length > 0 && (
                <div className="p-3 bg-[var(--bg-code)] border-b border-[var(--border-app)]">
                  <pre
                    className={`font-mono ${codeFont} text-[var(--accent-color)] overflow-x-auto leading-relaxed whitespace-pre`}
                  >
                    <code>{item.codeSnippet}</code>
                  </pre>
                </div>
              )}

              {/* Clean explanation text */}
              <div className={`p-3.5 ${explanationFont} text-[var(--text-secondary)] leading-relaxed`}>
                {item.explanation}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   Complexity & Concepts Tab
   ═══════════════════════════════════════════════════════════════════════ */

function ComplexityTab({
  result,
  prefs,
}: {
  result: CodeExplanation;
  prefs: UIPrefs;
}) {
  const explanationFont =
    prefs.fontSize === "large"
      ? "text-base"
      : prefs.fontSize === "medium"
      ? "text-sm"
      : "text-xs";

  return (
    <div className="space-y-6">
      {/* Complexity */}
      <section>
        <div className="flex items-center gap-2 mb-3">
          <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-color)]" />
          <h3 className="text-xs font-semibold tracking-wider uppercase text-[var(--text-secondary)] font-mono">
            Complexity Analysis
          </h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
          <div className="border border-[var(--border-app)] bg-[var(--bg-card)] rounded-lg p-3">
            <div className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)] mb-1 font-mono">
              Time Complexity
            </div>
            <div className="text-sm font-mono font-semibold text-[var(--accent-color)]">
              {result.complexity.time}
            </div>
          </div>
          <div className="border border-[var(--border-app)] bg-[var(--bg-card)] rounded-lg p-3">
            <div className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)] mb-1 font-mono">
              Space Complexity
            </div>
            <div className="text-sm font-mono font-semibold text-[var(--accent-color)]">
              {result.complexity.space}
            </div>
          </div>
        </div>
        <div className={`bg-[var(--bg-card)] border border-[var(--border-app)] rounded-lg p-3.5 ${explanationFont} text-[var(--text-secondary)] leading-relaxed`}>
          {result.complexity.explanation}
        </div>
      </section>

      {/* Key Concepts */}
      <section>
        <div className="flex items-center gap-2 mb-3">
          <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-color)]" />
          <h3 className="text-xs font-semibold tracking-wider uppercase text-[var(--text-secondary)] font-mono">
            Key Concepts
          </h3>
        </div>
        <div className="space-y-2">
          {result.keyConcepts.map((kc, i) => (
            <div
              key={i}
              className="border border-[var(--border-app)] bg-[var(--bg-card)] rounded-lg p-3.5"
            >
              <div className="text-sm font-medium text-[var(--text-primary)] mb-1">
                {kc.concept}
              </div>
              <div className={`text-xs text-[var(--text-secondary)] leading-relaxed`}>
                {kc.description}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   Improvements Tab
   ═══════════════════════════════════════════════════════════════════════ */

function ImprovementsTab({
  result,
  prefs,
}: {
  result: CodeExplanation;
  prefs: UIPrefs;
}) {
  const explanationFont =
    prefs.fontSize === "large"
      ? "text-base"
      : prefs.fontSize === "medium"
      ? "text-sm"
      : "text-xs";

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 mb-3">
        <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-color)]" />
        <h3 className="text-xs font-semibold tracking-wider uppercase text-[var(--text-secondary)] font-mono">
          Suggested Improvements
        </h3>
      </div>
      {result.improvements.map((tip, i) => (
        <div
          key={i}
          className="flex gap-3 border border-[var(--border-app)] bg-[var(--bg-card)] rounded-lg p-3.5"
        >
          <span className="shrink-0 w-5 h-5 rounded bg-[var(--bg-surface)] border border-[var(--border-app)] flex items-center justify-center text-[10px] font-mono text-[var(--text-primary)]">
            {i + 1}
          </span>
          <p className={`${explanationFont} text-[var(--text-secondary)] leading-relaxed`}>
            {tip}
          </p>
        </div>
      ))}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   Raw JSON Tab
   ═══════════════════════════════════════════════════════════════════════ */

function RawTab({
  result,
  onCopyJson,
  copiedJson,
}: {
  result: CodeExplanation;
  onCopyJson: () => void;
  copiedJson: boolean;
}) {
  const json = JSON.stringify(result, null, 2);

  return (
    <div className="relative">
      <button
        onClick={onCopyJson}
        className="absolute top-2.5 right-2.5 px-2.5 py-1 text-[11px] font-mono uppercase tracking-wider rounded border border-[var(--border-app)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
      >
        {copiedJson ? "Copied!" : "Copy JSON"}
      </button>
      <pre className="text-xs bg-[var(--bg-code)] border border-[var(--border-app)] rounded-lg p-4 overflow-auto max-h-[calc(100vh-180px)] leading-relaxed text-[var(--text-primary)] font-mono">
        <code>{json}</code>
      </pre>
    </div>
  );
}
