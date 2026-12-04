"use client";

import type {
  UIPrefs,
  ThemeMode,
  AccentColor,
  EditorFontSize,
  SpacingMode,
} from "@/lib/types";

interface CustomizationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  prefs: UIPrefs;
  onUpdatePrefs: (newPrefs: Partial<UIPrefs>) => void;
  onResetPrefs: () => void;
}

const THEMES: { id: ThemeMode; name: string; desc: string; bg: string; border: string; text: string }[] = [
  {
    id: "zinc",
    name: "Zinc Dark",
    desc: "Default balanced zinc dark palette",
    bg: "#09090b",
    border: "#27272a",
    text: "#fafafa",
  },
  {
    id: "obsidian",
    name: "Obsidian Black",
    desc: "Ultra-deep pure OLED black canvas",
    bg: "#000000",
    border: "#1c1c1f",
    text: "#ffffff",
  },
  {
    id: "slate",
    name: "Slate Dark",
    desc: "Cool deep blue-slate developer theme",
    bg: "#0b1120",
    border: "#334155",
    text: "#f8fafc",
  },
  {
    id: "light",
    name: "Crisp Light",
    desc: "Clean high-contrast light mode",
    bg: "#f8fafc",
    border: "#cbd5e1",
    text: "#0f172a",
  },
];

const ACCENTS: { id: AccentColor; name: string; hex: string }[] = [
  { id: "emerald", name: "Emerald", hex: "#10b981" },
  { id: "blue", name: "Blue", hex: "#3b82f6" },
  { id: "amber", name: "Amber", hex: "#f59e0b" },
  { id: "rose", name: "Rose", hex: "#f43f5e" },
  { id: "monochrome", name: "Monochrome", hex: "#a1a1aa" },
];

export default function CustomizationDrawer({
  isOpen,
  onClose,
  prefs,
  onUpdatePrefs,
  onResetPrefs,
}: CustomizationDrawerProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* ── Backdrop ───────────────────────────────────────── */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* ── Slide-over Drawer ──────────────────────────────── */}
      <aside className="relative w-full max-w-sm sm:max-w-md h-full bg-[var(--bg-header)] border-l border-[var(--border-app)] text-[var(--text-primary)] shadow-2xl flex flex-col z-10 overflow-hidden animate-in slide-in-from-right duration-200">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-app)] bg-[var(--bg-surface)]">
          <div>
            <h2 className="text-sm font-semibold tracking-tight text-[var(--text-primary)] font-mono flex items-center gap-2">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="14"
                height="14"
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
              Workspace Customization
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Personalize theme, typography, and editor layout
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-app)] transition-colors"
            title="Close customization"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* ── Section 1: Theme Mode ────────────────────────── */}
          <div>
            <label className="block text-[11px] uppercase tracking-wider font-semibold text-[var(--text-secondary)] mb-2.5 font-mono">
              Theme Mode
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              {THEMES.map((t) => {
                const isSelected = prefs.theme === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => onUpdatePrefs({ theme: t.id })}
                    className={`p-3 rounded-lg border text-left transition-all relative ${
                      isSelected
                        ? "border-[var(--accent-color)] ring-1 ring-[var(--accent-color)] bg-[var(--bg-surface)]"
                        : "border-[var(--border-app)] hover:border-[var(--border-muted)] bg-[var(--bg-card)]"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-medium text-[var(--text-primary)]">
                        {t.name}
                      </span>
                      {/* Mini preview dot */}
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-black/20"
                        style={{ backgroundColor: t.bg }}
                      />
                    </div>
                    <p className="text-[10px] text-[var(--text-secondary)] leading-tight">
                      {t.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ── Section 2: Accent Color ──────────────────────── */}
          <div>
            <label className="block text-[11px] uppercase tracking-wider font-semibold text-[var(--text-secondary)] mb-2.5 font-mono">
              Accent Color
            </label>
            <div className="flex items-center gap-2.5 flex-wrap">
              {ACCENTS.map((a) => {
                const isSelected = prefs.accent === a.id;
                return (
                  <button
                    key={a.id}
                    onClick={() => onUpdatePrefs({ accent: a.id })}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-mono transition-all ${
                      isSelected
                        ? "border-[var(--accent-color)] ring-1 ring-[var(--accent-color)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold"
                        : "border-[var(--border-app)] hover:border-[var(--border-muted)] text-[var(--text-secondary)] bg-[var(--bg-card)]"
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: a.hex }}
                    />
                    {a.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* ── Section 3: Editor Typography ─────────────────── */}
          <div>
            <label className="block text-[11px] uppercase tracking-wider font-semibold text-[var(--text-secondary)] mb-2.5 font-mono">
              Editor Typography
            </label>

            {/* Font Size Pills */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-[var(--text-secondary)]">Font Size</span>
                <div className="flex items-center bg-[var(--bg-surface)] border border-[var(--border-app)] rounded p-0.5">
                  {(["small", "medium", "large"] as EditorFontSize[]).map((size) => (
                    <button
                      key={size}
                      onClick={() => onUpdatePrefs({ fontSize: size })}
                      className={`px-2.5 py-1 text-xs font-mono rounded capitalize transition-colors ${
                        prefs.fontSize === size
                          ? "bg-[var(--accent-bg)] text-[var(--accent-color)] font-semibold"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {size === "small" ? "12px" : size === "medium" ? "14px" : "16px"}
                    </button>
                  ))}
                </div>
              </div>

              {/* Show Line Numbers Toggle */}
              <div className="flex items-center justify-between p-2.5 rounded-lg border border-[var(--border-app)] bg-[var(--bg-card)]">
                <div>
                  <div className="text-xs font-medium text-[var(--text-primary)]">
                    Show Line Numbers
                  </div>
                  <div className="text-[10px] text-[var(--text-secondary)]">
                    Display gutter with numbered rows
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdatePrefs({ showLineNumbers: !prefs.showLineNumbers })}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                    prefs.showLineNumbers ? "bg-[var(--accent-color)]" : "bg-zinc-700"
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                      prefs.showLineNumbers ? "translate-x-4" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              {/* Word Wrap Toggle */}
              <div className="flex items-center justify-between p-2.5 rounded-lg border border-[var(--border-app)] bg-[var(--bg-card)]">
                <div>
                  <div className="text-xs font-medium text-[var(--text-primary)]">
                    Word Wrap
                  </div>
                  <div className="text-[10px] text-[var(--text-secondary)]">
                    Soft-wrap long lines in editor
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdatePrefs({ wordWrap: !prefs.wordWrap })}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                    prefs.wordWrap ? "bg-[var(--accent-color)]" : "bg-zinc-700"
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                      prefs.wordWrap ? "translate-x-4" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>

          {/* ── Section 4: Layout & Spacing ──────────────────── */}
          <div>
            <label className="block text-[11px] uppercase tracking-wider font-semibold text-[var(--text-secondary)] mb-2.5 font-mono">
              Workspace Layout
            </label>

            <div className="space-y-3">
              {/* Layout Mode (Split vs Stacked) */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => onUpdatePrefs({ layout: "split" })}
                  className={`p-3 rounded-lg border text-left transition-all ${
                    prefs.layout === "split"
                      ? "border-[var(--accent-color)] ring-1 ring-[var(--accent-color)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                      : "border-[var(--border-app)] text-[var(--text-secondary)] bg-[var(--bg-card)] hover:border-[var(--border-muted)]"
                  }`}
                >
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <span className="w-2.5 h-3.5 border border-current rounded-xs inline-block" />
                    <span className="w-2.5 h-3.5 border border-current rounded-xs inline-block" />
                    <span className="text-xs font-medium ml-1">Side-by-Side</span>
                  </div>
                  <p className="text-[10px] text-[var(--text-secondary)]">
                    Editor and breakdown side-by-side
                  </p>
                </button>

                <button
                  onClick={() => onUpdatePrefs({ layout: "stacked" })}
                  className={`p-3 rounded-lg border text-left transition-all ${
                    prefs.layout === "stacked"
                      ? "border-[var(--accent-color)] ring-1 ring-[var(--accent-color)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                      : "border-[var(--border-app)] text-[var(--text-secondary)] bg-[var(--bg-card)] hover:border-[var(--border-muted)]"
                  }`}
                >
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <div className="flex flex-col gap-0.5">
                      <span className="w-6 h-1.5 border border-current rounded-xs inline-block" />
                      <span className="w-6 h-1.5 border border-current rounded-xs inline-block" />
                    </div>
                    <span className="text-xs font-medium ml-1">Stacked</span>
                  </div>
                  <p className="text-[10px] text-[var(--text-secondary)]">
                    Top editor, bottom breakdown
                  </p>
                </button>
              </div>

              {/* Spacing Mode (Compact vs Comfortable) */}
              <div className="flex items-center justify-between p-2.5 rounded-lg border border-[var(--border-app)] bg-[var(--bg-card)]">
                <div>
                  <div className="text-xs font-medium text-[var(--text-primary)]">
                    Density Spacing
                  </div>
                  <div className="text-[10px] text-[var(--text-secondary)]">
                    Adjust padding density across panels
                  </div>
                </div>

                <div className="flex items-center bg-[var(--bg-surface)] border border-[var(--border-app)] rounded p-0.5">
                  {(["compact", "comfortable"] as SpacingMode[]).map((mode) => (
                    <button
                      key={mode}
                      onClick={() => onUpdatePrefs({ spacing: mode })}
                      className={`px-2 py-1 text-xs font-mono rounded capitalize transition-colors ${
                        prefs.spacing === mode
                          ? "bg-[var(--accent-bg)] text-[var(--accent-color)] font-semibold"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-[var(--border-app)] bg-[var(--bg-surface)] flex items-center justify-between gap-3">
          <button
            onClick={onResetPrefs}
            className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] px-3 py-1.5 rounded border border-[var(--border-app)] hover:bg-[var(--bg-card)] transition-colors font-mono"
          >
            Reset to Defaults
          </button>

          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded text-xs font-semibold bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:opacity-90 transition-opacity font-mono"
          >
            Done
          </button>
        </div>
      </aside>
    </div>
  );
}
