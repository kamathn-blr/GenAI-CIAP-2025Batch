"use client";

import { useRef, useMemo } from "react";
import type { UIPrefs, WebhookResult } from "@/lib/types";

interface CodeInputProps {
  code: string;
  setCode: (code: string) => void;
  language: string;
  setLanguage: (lang: string) => void;
  languages: string[];
  level: string;
  setLevel: (level: string) => void;
  levels: string[];
  webhookUrl: string;
  setWebhookUrl: (url: string) => void;
  showWebhook: boolean;
  setShowWebhook: (show: boolean) => void;
  onExplain: () => void;
  loading: boolean;
  error: string;
  webhookResult: WebhookResult | null;
  prefs: UIPrefs;
}

export default function CodeInput({
  code,
  setCode,
  language,
  setLanguage,
  languages,
  level,
  setLevel,
  levels,
  webhookUrl,
  setWebhookUrl,
  showWebhook,
  setShowWebhook,
  onExplain,
  loading,
  error,
  webhookResult,
  prefs,
}: CodeInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);

  const charCount = code.length;
  const charOverLimit = charCount > 15_000;

  // Calculate line numbers
  const lineNumbers = useMemo(() => {
    const count = Math.max(1, code.split("\n").length);
    return Array.from({ length: count }, (_, i) => i + 1);
  }, [code]);

  // Synchronize scroll between gutter and textarea
  const handleScroll = () => {
    if (textareaRef.current && gutterRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  const handleClear = () => {
    setCode("");
  };

  // Dynamic typography sizing
  const fontStyle =
    prefs.fontSize === "large"
      ? "text-base leading-8"
      : prefs.fontSize === "medium"
      ? "text-sm leading-7"
      : "text-xs leading-6";

  const paddingStyle = prefs.spacing === "compact" ? "p-2.5 gap-2" : "p-3.5 gap-3";

  return (
    <div className={`flex flex-col h-full bg-[var(--bg-app)] ${paddingStyle} transition-colors`}>
      {/* ── Editor Toolbar ─────────────────────────────────── */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <span className="text-[11px] uppercase tracking-wider text-[var(--text-secondary)] font-semibold font-mono">
          Code Editor
        </span>

        <div className="flex items-center gap-1.5">
          {/* Clear Button */}
          {code && (
            <button
              type="button"
              onClick={handleClear}
              className="px-2 py-0.5 text-[11px] font-mono text-[var(--text-muted)] hover:text-[var(--text-primary)] bg-[var(--bg-surface)] border border-[var(--border-app)] rounded hover:bg-[var(--bg-card)] transition-colors"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* ── Textarea with Optional Line Numbers & Word Wrap ───── */}
      <div className="flex-1 relative min-h-0 border border-[var(--border-app)] rounded-lg overflow-hidden bg-[var(--bg-code)] flex focus-within:border-[var(--accent-color)] transition-colors">
        {/* Line Gutter */}
        {prefs.showLineNumbers && (
          <div
            ref={gutterRef}
            aria-hidden="true"
            className={`w-8 sm:w-10 py-3 pr-1.5 sm:pr-2 select-none text-right font-mono ${fontStyle} text-[var(--text-muted)] bg-[var(--bg-surface)] border-r border-[var(--border-app)] overflow-hidden shrink-0`}
          >
            {lineNumbers.map((n) => (
              <div key={n}>{n}</div>
            ))}
          </div>
        )}

        {/* Textarea */}
        <textarea
          ref={textareaRef}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          onScroll={handleScroll}
          placeholder="Paste or type code here…"
          spellCheck={false}
          className={`code-input w-full h-full p-2.5 sm:p-3 font-mono ${fontStyle} text-[var(--text-primary)] resize-none bg-transparent placeholder:text-[var(--text-muted)] focus:outline-none ${
            prefs.wordWrap ? "whitespace-pre-wrap break-words" : "whitespace-pre overflow-auto"
          }`}
        />

        {/* Character Counter */}
        <span
          className={`absolute bottom-2 right-3 text-[10px] font-mono pointer-events-none px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-app)] ${
            charOverLimit ? "text-red-400 border-red-800/80" : "text-[var(--text-muted)]"
          }`}
        >
          {charCount.toLocaleString()} / 15,000
        </span>
      </div>

      {/* ── Selectors Row ──────────────────────────────────── */}
      <div className="flex gap-2 shrink-0">
        <div className="flex-1">
          <label className="block text-[10px] uppercase tracking-wider text-[var(--text-secondary)] mb-1 font-mono">
            Language
          </label>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="w-full bg-[var(--bg-surface)] border border-[var(--border-app)] text-[var(--text-primary)] rounded px-2 py-1.5 text-xs font-mono focus:outline-none focus:border-[var(--accent-color)]"
          >
            {languages.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1">
          <label className="block text-[10px] uppercase tracking-wider text-[var(--text-secondary)] mb-1 font-mono">
            Depth Level
          </label>
          <select
            value={level}
            onChange={(e) => setLevel(e.target.value)}
            className="w-full bg-[var(--bg-surface)] border border-[var(--border-app)] text-[var(--text-primary)] rounded px-2 py-1.5 text-xs font-mono focus:outline-none focus:border-[var(--accent-color)]"
          >
            {levels.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* ── Webhook URL (Collapsible) ──────────────────────── */}
      <div className="text-xs shrink-0">
        <button
          type="button"
          onClick={() => setShowWebhook(!showWebhook)}
          className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors flex items-center gap-1 font-mono"
        >
          <span
            className="inline-block transition-transform duration-150"
            style={{ transform: showWebhook ? "rotate(90deg)" : "rotate(0deg)" }}
          >
            ▸
          </span>
          Outbound Webhook URL (optional)
        </button>
        {showWebhook && (
          <input
            type="url"
            placeholder="https://your-server.com/webhook"
            value={webhookUrl}
            onChange={(e) => setWebhookUrl(e.target.value)}
            className="mt-1 w-full bg-[var(--bg-surface)] border border-[var(--border-app)] text-[var(--text-primary)] rounded px-2.5 py-1.5 text-xs font-mono placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-color)]"
          />
        )}
      </div>

      {/* ── Error Display ──────────────────────────────────── */}
      {error && (
        <div className="text-xs text-red-400 bg-red-950/40 border border-red-900/60 rounded px-3 py-2 shrink-0">
          {error}
        </div>
      )}

      {/* ── Webhook Dispatch Status ────────────────────────── */}
      {webhookResult && (
        <div
          className={`text-xs rounded px-3 py-2 border font-mono shrink-0 ${
            webhookResult.delivered
              ? "text-emerald-400 bg-emerald-950/30 border-emerald-900/60"
              : "text-amber-400 bg-amber-950/30 border-amber-900/60"
          }`}
        >
          Webhook: {webhookResult.delivered ? "Delivered" : "Failed"}
          {webhookResult.statusCode && ` (HTTP ${webhookResult.statusCode})`}
          {webhookResult.error && ` — ${webhookResult.error}`}
        </div>
      )}

      {/* ── Explain Button ─────────────────────────────────── */}
      <button
        onClick={onExplain}
        disabled={loading || charOverLimit || code.trim().length === 0}
        className="w-full py-2.5 rounded-lg bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-xs shrink-0 font-mono"
      >
        {loading ? (
          <>
            <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
            Analyzing Code…
          </>
        ) : (
          "Explain Code"
        )}
      </button>
    </div>
  );
}
