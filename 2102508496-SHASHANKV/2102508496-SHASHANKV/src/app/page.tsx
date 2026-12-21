"use client";

import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import type {
  CodeExplanation,
  ModelInfo,
  UIPrefs,
  WebhookResult,
} from "@/lib/types";
import { DEFAULT_UI_PREFS } from "@/lib/types";
import { detectProvider } from "@/lib/ai-provider";
import Header from "@/components/Header";
import CodeInput from "@/components/CodeInput";
import ResultTabs from "@/components/ResultTabs";
import CustomizationDrawer from "@/components/CustomizationDrawer";

const LANGUAGES = [
  "Auto-detect",
  "Python",
  "JavaScript",
  "TypeScript",
  "C++",
  "Java",
  "SQL",
  "Go",
];
const LEVELS = ["Beginner", "Intermediate", "Deep Dive"] as const;

export default function HomePage() {
  // ─── Settings State ─────────────────────────────────────────────────
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [useDemoKey, setUseDemoKey] = useState(true);
  const [models, setModels] = useState<ModelInfo[]>([
    {
      id: "gemini-3.1-flash-lite",
      displayName: "Gemini 3.1 Flash-Lite (Demo)",
    },
  ]);
  const [selectedModel, setSelectedModel] = useState("gemini-3.1-flash-lite");
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsError, setModelsError] = useState("");
  const modelsAbortRef = useRef<AbortController | null>(null);

  // ─── UI Customization Preferences State ─────────────────────────────
  const [uiPrefs, setUiPrefs] = useState<UIPrefs>(DEFAULT_UI_PREFS);
  const [isCustomizeOpen, setIsCustomizeOpen] = useState(false);

  // Dynamically detect provider based on key prefix & custom baseUrl
  const detectedProvider = useMemo(() => {
    if (useDemoKey) return "Gemini";
    return detectProvider(apiKey, baseUrl).provider;
  }, [apiKey, baseUrl, useDemoKey]);

  // Load saved settings & UI preferences on mount
  // Keys are stored in sessionStorage (cleared on tab close) for security
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        // Read key from sessionStorage; migrate & purge from localStorage if present from older versions
        let savedKey = sessionStorage.getItem("codelens_api_key");
        const legacyKey = localStorage.getItem("codelens_api_key");
        if (legacyKey) {
          savedKey = legacyKey;
          sessionStorage.setItem("codelens_api_key", legacyKey);
          localStorage.removeItem("codelens_api_key");
        }

        let savedBaseUrl = sessionStorage.getItem("codelens_base_url");
        const legacyBaseUrl = localStorage.getItem("codelens_base_url");
        if (legacyBaseUrl) {
          savedBaseUrl = legacyBaseUrl;
          sessionStorage.setItem("codelens_base_url", legacyBaseUrl);
          localStorage.removeItem("codelens_base_url");
        }

        const savedDemo = sessionStorage.getItem("codelens_use_demo") ?? localStorage.getItem("codelens_use_demo");
        const savedPrefs = localStorage.getItem("codelens_ui_prefs");

        if (savedKey) setApiKey(savedKey);
        if (savedBaseUrl) setBaseUrl(savedBaseUrl);
        if (savedDemo !== null) setUseDemoKey(savedDemo === "true");
        else if (savedKey) setUseDemoKey(false);

        if (savedPrefs) {
          const parsed = JSON.parse(savedPrefs);
          setUiPrefs((prev) => ({ ...prev, ...parsed }));
        }
      } catch {}
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const handleApiKeyChange = (key: string) => {
    setApiKey(key);
    try {
      if (key) {
        sessionStorage.setItem("codelens_api_key", key);
      } else {
        sessionStorage.removeItem("codelens_api_key");
      }
      localStorage.removeItem("codelens_api_key"); // Ensure never lingering in localStorage
    } catch {}
  };

  const handleBaseUrlChange = (url: string) => {
    setBaseUrl(url);
    try {
      if (url) {
        sessionStorage.setItem("codelens_base_url", url);
      } else {
        sessionStorage.removeItem("codelens_base_url");
      }
      localStorage.removeItem("codelens_base_url");
    } catch {}
  };

  const handleUseDemoKeyChange = (use: boolean) => {
    setUseDemoKey(use);
    if (use) {
      setSelectedModel("gemini-3.1-flash-lite");
      setModels([
        {
          id: "gemini-3.1-flash-lite",
          displayName: "Gemini 3.1 Flash-Lite (Demo)",
        },
      ]);
    } else {
      setModels([]);
      setSelectedModel("");
    }
    try {
      sessionStorage.setItem("codelens_use_demo", String(use));
    } catch {}
  };

  const handleUpdatePrefs = (newPrefs: Partial<UIPrefs>) => {
    setUiPrefs((prev) => {
      const updated = { ...prev, ...newPrefs };
      try {
        localStorage.setItem("codelens_ui_prefs", JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  const handleResetPrefs = () => {
    setUiPrefs(DEFAULT_UI_PREFS);
    try {
      localStorage.removeItem("codelens_ui_prefs");
    } catch {}
  };

  // ─── Input State ────────────────────────────────────────────────────
  const [code, setCode] = useState("");
  const [language, setLanguage] = useState("Auto-detect");
  const [level, setLevel] = useState<(typeof LEVELS)[number]>("Intermediate");
  const [webhookUrl, setWebhookUrl] = useState("");
  const [showWebhook, setShowWebhook] = useState(false);
  const [mobileTab, setMobileTab] = useState<"editor" | "results">("editor");

  // ─── Output State ───────────────────────────────────────────────────
  const [result, setResult] = useState<CodeExplanation | null>(null);
  const [webhookResult, setWebhookResult] = useState<WebhookResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // ─── Load Models ────────────────────────────────────────────────────
  const loadModels = useCallback(async () => {
    modelsAbortRef.current?.abort();
    const controller = new AbortController();
    modelsAbortRef.current = controller;
    setModelsLoading(true);
    setModelsError("");
    try {
      const res = await fetch("/api/models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          useDemoKey,
          apiKey: useDemoKey ? undefined : apiKey || undefined,
          baseUrl: useDemoKey ? undefined : baseUrl || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load models");

      const fetchedModels: ModelInfo[] = data.models ?? [];
      setModels(fetchedModels);

      if (fetchedModels.length > 0) {
        setSelectedModel((current) =>
          fetchedModels.some((m) => m.id === current)
            ? current
            : fetchedModels[0].id
        );
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setModelsError(
        err instanceof Error ? err.message : "Failed to load models"
      );
    } finally {
      setModelsLoading(false);
    }
  }, [apiKey, baseUrl, useDemoKey]);

  useEffect(() => {
    if (useDemoKey) {
      const timer = window.setTimeout(() => void loadModels(), 0);
      return () => {
        window.clearTimeout(timer);
        modelsAbortRef.current?.abort();
      };
    }

    if (!apiKey.trim() && !baseUrl.trim()) {
      const timer = window.setTimeout(() => {
        setModels([]);
        setSelectedModel("");
      }, 0);
      return () => {
        window.clearTimeout(timer);
        modelsAbortRef.current?.abort();
      };
    }

    const timer = window.setTimeout(() => void loadModels(), 500);
    return () => {
      window.clearTimeout(timer);
      modelsAbortRef.current?.abort();
    };
  }, [apiKey, baseUrl, useDemoKey, loadModels]);

  // ─── Explain Code (Dedicated Internal Route with Zero DevTools Leakage) ──
  const handleExplain = useCallback(async () => {
    if (!code.trim()) {
      setError("Please paste some code to analyze.");
      return;
    }
    setLoading(true);
    setError("");
    setResult(null);
    setWebhookResult(null);

    try {
      const res = await fetch("/api/explain", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          code,
          language,
          level,
          model: selectedModel || undefined,
          useDemoKey,
          apiKey: useDemoKey ? undefined : apiKey || undefined,
          baseUrl: useDemoKey ? undefined : baseUrl || undefined,
          webhookUrl: webhookUrl || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Explanation failed");

      // Separate webhook result from explanation
      const { webhook, ...explanation } = data;
      setResult(explanation as CodeExplanation);
      if (webhook) setWebhookResult(webhook as WebhookResult);
      // Auto-switch to results tab on mobile screens so users immediately see output
      setMobileTab("results");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }, [code, language, level, selectedModel, apiKey, baseUrl, useDemoKey, webhookUrl]);

  return (
    <div
      data-theme={uiPrefs.theme}
      data-accent={uiPrefs.accent}
      className="flex flex-col min-h-[100dvh] h-[100dvh] bg-[var(--bg-app)] text-[var(--text-primary)] transition-colors"
    >
      <Header
        apiKey={apiKey}
        setApiKey={handleApiKeyChange}
        useDemoKey={useDemoKey}
        setUseDemoKey={handleUseDemoKeyChange}
        baseUrl={baseUrl}
        setBaseUrl={handleBaseUrlChange}
        detectedProvider={detectedProvider}
        models={models}
        selectedModel={selectedModel}
        setSelectedModel={setSelectedModel}
        onLoadModels={loadModels}
        modelsLoading={modelsLoading}
        modelsError={modelsError}
        onOpenCustomize={() => setIsCustomizeOpen(true)}
      />

      {/* ── Mobile View Segmented Tab Bar (< 1024px) ──────── */}
      <div className="flex lg:hidden items-center border-b border-[var(--border-app)] bg-[var(--bg-surface)] px-3 py-1.5 gap-2 shrink-0">
        <button
          type="button"
          onClick={() => setMobileTab("editor")}
          className={`flex-1 py-1.5 text-xs font-mono font-medium rounded transition-colors text-center ${
            mobileTab === "editor"
              ? "bg-[var(--bg-card)] text-[var(--text-primary)] border border-[var(--border-app)] shadow-sm"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          Code Editor
        </button>
        <button
          type="button"
          onClick={() => setMobileTab("results")}
          className={`flex-1 py-1.5 text-xs font-mono font-medium rounded transition-colors text-center flex items-center justify-center gap-1.5 ${
            mobileTab === "results"
              ? "bg-[var(--bg-card)] text-[var(--text-primary)] border border-[var(--border-app)] shadow-sm"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          Analysis Breakdown
          {result && (
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-color)]" />
          )}
        </button>
      </div>

      {/* ── Mobile Layout Container (< 1024px) ─────────────── */}
      <div className="flex lg:hidden flex-1 overflow-hidden">
        {mobileTab === "editor" ? (
          <div className="w-full h-full flex flex-col">
            <CodeInput
              code={code}
              setCode={setCode}
              language={language}
              setLanguage={setLanguage}
              languages={LANGUAGES}
              level={level}
              setLevel={(l) => setLevel(l as (typeof LEVELS)[number])}
              levels={[...LEVELS]}
              webhookUrl={webhookUrl}
              setWebhookUrl={setWebhookUrl}
              showWebhook={showWebhook}
              setShowWebhook={setShowWebhook}
              onExplain={handleExplain}
              loading={loading}
              error={error}
              webhookResult={webhookResult}
              prefs={uiPrefs}
            />
          </div>
        ) : (
          <div className="w-full h-full overflow-auto bg-[var(--bg-app)]">
            <ResultTabs result={result} loading={loading} prefs={uiPrefs} />
          </div>
        )}
      </div>

      {/* ── Desktop Workspace Main (>= 1024px) ──────────────── */}
      <div className="hidden lg:flex flex-1 overflow-hidden">
        {uiPrefs.layout === "split" ? (
          <div className="flex flex-1 overflow-hidden flex-row">
            {/* Left Pane */}
            <div className="w-[460px] xl:w-[500px] border-r border-[var(--border-app)] flex flex-col shrink-0">
              <CodeInput
                code={code}
                setCode={setCode}
                language={language}
                setLanguage={setLanguage}
                languages={LANGUAGES}
                level={level}
                setLevel={(l) => setLevel(l as (typeof LEVELS)[number])}
                levels={[...LEVELS]}
                webhookUrl={webhookUrl}
                setWebhookUrl={setWebhookUrl}
                showWebhook={showWebhook}
                setShowWebhook={setShowWebhook}
                onExplain={handleExplain}
                loading={loading}
                error={error}
                webhookResult={webhookResult}
                prefs={uiPrefs}
              />
            </div>

            {/* Right Pane */}
            <div className="flex-1 overflow-auto bg-[var(--bg-app)]">
              <ResultTabs result={result} loading={loading} prefs={uiPrefs} />
            </div>
          </div>
        ) : (
          <div className="flex flex-1 overflow-hidden flex-col">
            {/* Top Pane (Editor) */}
            <div className="w-full h-[45vh] min-h-[280px] max-h-[500px] border-b border-[var(--border-app)] flex flex-col shrink-0">
              <CodeInput
                code={code}
                setCode={setCode}
                language={language}
                setLanguage={setLanguage}
                languages={LANGUAGES}
                level={level}
                setLevel={(l) => setLevel(l as (typeof LEVELS)[number])}
                levels={[...LEVELS]}
                webhookUrl={webhookUrl}
                setWebhookUrl={setWebhookUrl}
                showWebhook={showWebhook}
                setShowWebhook={setShowWebhook}
                onExplain={handleExplain}
                loading={loading}
                error={error}
                webhookResult={webhookResult}
                prefs={uiPrefs}
              />
            </div>

            {/* Bottom Pane (Breakdown) */}
            <div className="flex-1 overflow-auto bg-[var(--bg-app)]">
              <ResultTabs result={result} loading={loading} prefs={uiPrefs} />
            </div>
          </div>
        )}
      </div>

      {/* ── Customization Drawer ─────────────────────────────── */}
      <CustomizationDrawer
        isOpen={isCustomizeOpen}
        onClose={() => setIsCustomizeOpen(false)}
        prefs={uiPrefs}
        onUpdatePrefs={handleUpdatePrefs}
        onResetPrefs={handleResetPrefs}
      />
    </div>
  );
}
