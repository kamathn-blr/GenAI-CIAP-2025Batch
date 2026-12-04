"use client";

import { useState } from "react";
import type { ModelInfo, ProviderName } from "@/lib/types";
import Link from "next/link";

interface HeaderProps {
  apiKey: string;
  setApiKey: (key: string) => void;
  useDemoKey: boolean;
  setUseDemoKey: (use: boolean) => void;
  baseUrl: string;
  setBaseUrl: (url: string) => void;
  detectedProvider: ProviderName;
  models: ModelInfo[];
  selectedModel: string;
  setSelectedModel: (model: string) => void;
  onLoadModels: () => void;
  modelsLoading: boolean;
  modelsError: string;
  onOpenCustomize: () => void;
}

const PROVIDER_STYLES: Record<ProviderName, { badge: string; dot: string }> = {
  Gemini: {
    badge: "bg-emerald-950/70 text-emerald-400 border-emerald-800/70",
    dot: "bg-emerald-400",
  },
  Groq: {
    badge: "bg-amber-950/70 text-amber-400 border-amber-800/70",
    dot: "bg-amber-400",
  },
  xAI: {
    badge: "bg-zinc-800 text-zinc-200 border-zinc-700",
    dot: "bg-zinc-300",
  },
  OpenAI: {
    badge: "bg-teal-950/70 text-teal-300 border-teal-800/70",
    dot: "bg-teal-400",
  },
  OpenRouter: {
    badge: "bg-indigo-950/70 text-indigo-300 border-indigo-800/70",
    dot: "bg-indigo-400",
  },
  NVIDIA: {
    badge: "bg-lime-950/70 text-lime-400 border-lime-800/70",
    dot: "bg-lime-400",
  },
  Custom: {
    badge: "bg-purple-950/70 text-purple-300 border-purple-800/70",
    dot: "bg-purple-400",
  },
};

export default function Header({
  apiKey,
  setApiKey,
  useDemoKey,
  setUseDemoKey,
  baseUrl,
  setBaseUrl,
  detectedProvider,
  models,
  selectedModel,
  setSelectedModel,
  onLoadModels,
  modelsLoading,
  modelsError,
  onOpenCustomize,
}: HeaderProps) {
  const [showKey, setShowKey] = useState(false);
  const [showBaseUrl, setShowBaseUrl] = useState(false);
  const [mobileConfigOpen, setMobileConfigOpen] = useState(false);

  const providerStyle =
    PROVIDER_STYLES[detectedProvider] || PROVIDER_STYLES.Gemini;

  return (
    <header className="border-b border-[var(--border-app)] bg-[var(--bg-header)] px-3 sm:px-4 py-2 transition-colors">
      {/* ── Main Header Row ──────────────────────────────────── */}
      <div className="flex items-center justify-between gap-2.5">
        {/* App Logo & Title */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <Link href="/" className="flex items-center gap-2 shrink-0">
            <div className="w-7 h-7 rounded bg-[var(--btn-primary-bg)] flex items-center justify-center">
              <span className="text-[var(--btn-primary-text)] font-bold text-xs font-mono">
                &lt;/&gt;
              </span>
            </div>
            <span className="text-sm sm:text-base font-semibold tracking-tight text-[var(--text-primary)] font-mono">
              CodeLens
            </span>
          </Link>

          {/* Provider Badge */}
          <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] sm:text-[11px] font-mono font-medium border ${providerStyle.badge}`}
            title={`Detected Provider: ${detectedProvider}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${providerStyle.dot}`} />
            <span className="max-w-[85px] sm:max-w-none truncate">
              {useDemoKey ? "Gemini (Demo)" : detectedProvider}
            </span>
          </span>
        </div>

        {/* ── Desktop Inline Controls (Hidden on Mobile < 768px) ── */}
        <div className="hidden md:flex items-center gap-2 flex-1 min-w-0 justify-end">
          {/* Demo Key Toggle */}
          <label className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)] shrink-0 cursor-pointer select-none px-2 py-1 rounded hover:bg-[var(--bg-surface)] border border-transparent hover:border-[var(--border-app)] transition-colors">
            <input
              type="checkbox"
              checked={useDemoKey}
              onChange={(e) => setUseDemoKey(e.target.checked)}
              className="accent-[var(--accent-color)] w-3.5 h-3.5"
            />
            Demo Key
          </label>

          {/* BYOK Input with Eye and Custom Base URL Toggle */}
          {!useDemoKey && (
            <div className="flex items-center gap-1 bg-[var(--bg-surface)] border border-[var(--border-app)] rounded px-1.5 py-0.5 max-w-[280px] lg:max-w-[340px] flex-1">
              <input
                type={showKey ? "text" : "password"}
                placeholder="Paste API key (AIza..., gsk_..., etc.)"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                className="bg-transparent text-xs font-mono text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none flex-1 min-w-[100px] px-1 py-0.5"
              />

              {/* Show/Hide Eye Toggle */}
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                title={showKey ? "Hide key" : "Show key"}
                className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors rounded hover:bg-[var(--bg-card)] text-xs"
              >
                {showKey ? (
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                    <line x1="1" y1="1" x2="23" y2="23" />
                  </svg>
                ) : (
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </button>

              {/* Custom Base URL Toggle */}
              <button
                type="button"
                onClick={() => setShowBaseUrl(!showBaseUrl)}
                title="Configure custom base URL"
                className={`p-1 transition-colors rounded hover:bg-[var(--bg-card)] text-xs ${
                  showBaseUrl || baseUrl
                    ? "text-[var(--accent-color)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="12" cy="12" r="3" />
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
                </svg>
              </button>
            </div>
          )}

          {/* Load Models Button */}
          <button
            onClick={onLoadModels}
            disabled={modelsLoading}
            title="Refresh models"
            className="shrink-0 px-2.5 py-1 text-xs font-medium rounded border border-[var(--border-app)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-card)] transition-colors disabled:opacity-50"
          >
            {modelsLoading ? (
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 border border-current border-t-transparent rounded-full animate-spin" />
                Loading…
              </span>
            ) : (
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M20 11a8.1 8.1 0 0 0-15.5-2M4 5v4h4" />
                <path d="M4 13a8.1 8.1 0 0 0 15.5 2M20 19v-4h-4" />
              </svg>
            )}
          </button>

          {/* Model Selector Dropdown */}
          {models.length > 0 && (
            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              disabled={useDemoKey}
              title={useDemoKey ? "Demo model is locked" : "Select model"}
              className="bg-[var(--bg-surface)] border border-[var(--border-app)] text-[var(--text-primary)] rounded px-2 py-1 text-xs font-mono max-w-[190px] lg:max-w-[220px] focus:outline-none focus:border-[var(--accent-color)] truncate"
            >
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.displayName || m.id}
                </option>
              ))}
            </select>
          )}

          {/* Error Pill */}
          {modelsError && (
            <span
              className="text-xs text-red-400 truncate max-w-[140px] bg-red-950/40 border border-red-900/60 px-2 py-0.5 rounded"
              title={modelsError}
            >
              {modelsError}
            </span>
          )}
        </div>

        {/* ── Action Buttons (Always Visible) ─────────────────── */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Mobile Config Toggle (< 768px) */}
          <button
            type="button"
            onClick={() => setMobileConfigOpen(!mobileConfigOpen)}
            className={`md:hidden px-2 py-1 text-xs font-mono rounded border transition-colors flex items-center gap-1 ${
              mobileConfigOpen
                ? "bg-[var(--accent-bg)] border-[var(--accent-border)] text-[var(--accent-color)]"
                : "border-[var(--border-app)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
            }`}
            title="Configure AI model & API key"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
              <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
              <line x1="12" y1="22.08" x2="12" y2="12" />
            </svg>
            <span className="text-[11px]">Model</span>
          </button>

          {/* Customize Button */}
          <button
            type="button"
            onClick={onOpenCustomize}
            className="px-2 sm:px-2.5 py-1 text-xs font-medium rounded border border-[var(--border-app)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition-colors flex items-center gap-1.5 font-mono"
            title="Customize workspace (Theme, Accent, Typography, Layout)"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-[var(--accent-color)]"
            >
              <line x1="4" y1="21" x2="4" y2="14" />
              <line x1="4" y1="10" x2="4" y2="3" />
              <line x1="12" y1="21" x2="12" y2="12" />
              <line x1="12" y1="8" x2="12" y2="3" />
              <line x1="20" y1="21" x2="20" y2="16" />
              <line x1="20" y1="12" x2="20" y2="3" />
              <line x1="1" y1="14" x2="7" y2="14" />
              <line x1="9" y1="8" x2="15" y2="8" />
              <line x1="17" y1="16" x2="23" y2="16" />
            </svg>
            <span className="hidden sm:inline">Customize</span>
          </button>

          {/* API Docs Link */}
          <Link
            href="/docs"
            className="px-2 sm:px-2.5 py-1 text-xs font-medium rounded border border-[var(--border-app)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition-colors font-mono"
          >
            Docs
          </Link>
        </div>
      </div>

      {/* ── Mobile Config Drawer / Dropdown (< 768px) ────────── */}
      {mobileConfigOpen && (
        <div className="md:hidden mt-2.5 pt-2.5 border-t border-[var(--border-muted)] flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={useDemoKey}
                onChange={(e) => setUseDemoKey(e.target.checked)}
                className="accent-[var(--accent-color)] w-3.5 h-3.5"
              />
              Demo Key
            </label>

            <button
              onClick={onLoadModels}
              disabled={modelsLoading}
              className="px-2.5 py-1 text-xs font-medium rounded border border-[var(--border-app)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-card)] transition-colors disabled:opacity-50"
            >
              {modelsLoading ? "Loading…" : "Load Models"}
            </button>
          </div>

          {/* BYOK Input on Mobile */}
          {!useDemoKey && (
            <div className="flex items-center gap-1 bg-[var(--bg-surface)] border border-[var(--border-app)] rounded px-2 py-1 w-full">
              <input
                type={showKey ? "text" : "password"}
                placeholder="Paste API key"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                className="bg-transparent text-xs font-mono text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none flex-1 min-w-0"
              />
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                className="p-1 text-[var(--text-secondary)]"
              >
                {showKey ? "Hide" : "Show"}
              </button>
              <button
                type="button"
                onClick={() => setShowBaseUrl(!showBaseUrl)}
                className={`p-1 text-xs ${showBaseUrl ? "text-[var(--accent-color)]" : "text-[var(--text-secondary)]"}`}
              >
                ⚙
              </button>
            </div>
          )}

          {/* Model Selector on Mobile */}
          {models.length > 0 && (
            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              disabled={useDemoKey}
              title={useDemoKey ? "Demo model is locked" : "Select model"}
              className="bg-[var(--bg-surface)] border border-[var(--border-app)] text-[var(--text-primary)] rounded px-2 py-1.5 text-xs font-mono w-full focus:outline-none focus:border-[var(--accent-color)]"
            >
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.displayName || m.id}
                </option>
              ))}
            </select>
          )}

          {modelsError && (
            <div className="text-xs text-red-400 bg-red-950/40 border border-red-900/60 p-1.5 rounded">
              {modelsError}
            </div>
          )}
        </div>
      )}

      {/* ── Collapsible Custom Base URL Input ─────────────── */}
      {!useDemoKey && showBaseUrl && (
        <div className="mt-2.5 pt-2 border-t border-[var(--border-muted)] flex items-center gap-2 flex-wrap sm:flex-nowrap">
          <span className="text-[11px] text-[var(--text-secondary)] font-mono shrink-0">
            Base URL:
          </span>
          <input
            type="url"
            placeholder="e.g. http://localhost:11434/v1 or https://openrouter.ai/api/v1"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            className="bg-[var(--bg-surface)] border border-[var(--border-app)] text-[var(--text-primary)] rounded px-2 py-0.5 text-xs font-mono flex-1 focus:outline-none focus:border-[var(--accent-color)] min-w-[200px]"
          />
          {baseUrl && (
            <button
              onClick={() => setBaseUrl("")}
              className="text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)] px-1"
            >
              Reset
            </button>
          )}
        </div>
      )}
    </header>
  );
}
