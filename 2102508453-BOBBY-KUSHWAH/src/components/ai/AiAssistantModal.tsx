"use client";

import React, { useState } from "react";
import { Sparkles, Check, AlertCircle, Cpu, Loader2, Info } from "lucide-react";
import { ComplaintCategory, ComplaintPriority, ComplaintAiAnalysis } from "@/types";

interface AiAssistantProps {
  description: string;
  location?: string;
  onApply: (
    category: ComplaintCategory,
    priority: ComplaintPriority,
    aiAnalysis?: ComplaintAiAnalysis
  ) => void;
  onAnalysisReady?: (aiAnalysis: ComplaintAiAnalysis) => void;
}

export function AiAssistantModal({
  description,
  location,
  onApply,
  onAnalysisReady,
}: AiAssistantProps) {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [analysis, setAnalysis] = useState<{
    category: ComplaintCategory;
    priority: ComplaintPriority;
    rawCategory: string;
    rawPriority: string;
    summary: string;
    suggested_action: string;
    recommended_actions: string[];
    urgency_rationale?: string;
    confidence?: number;
    source?: string;
  } | null>(null);

  const runAiAnalysis = async () => {
    if (!description || description.trim().length < 5) {
      alert("Please enter a brief complaint description first so Gemini AI can analyze it!");
      return;
    }

    setLoading(true);
    setErrorMsg("");

    try {
      const res = await fetch("/api/ai/analyze-complaint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description, location }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Server responded with status ${res.status}`);
      }

      const data = await res.json();

      // Normalize Category to valid type
      const catMap: Record<string, ComplaintCategory> = {
        electrical: "electrical",
        plumbing: "plumbing",
        furniture: "furniture",
        cleaning: "cleaning",
        internet: "internet",
        "classroom equipment": "classroom_equipment",
        classroom_equipment: "classroom_equipment",
        other: "other",
      };

      const normCategory =
        catMap[data.category?.toLowerCase()?.trim()] || "other";

      // Normalize Priority to valid type
      const prioMap: Record<string, ComplaintPriority> = {
        low: "low",
        medium: "medium",
        high: "high",
        critical: "critical",
      };

      const normPriority =
        prioMap[data.priority?.toLowerCase()?.trim()] || "medium";

      const structuredObj: ComplaintAiAnalysis = {
        suggestedCategory: normCategory,
        suggestedPriority: normPriority,
        confidence: data.confidence || 0.95,
        summary: data.summary || description.slice(0, 80),
        urgencyReason:
          data.urgency_rationale || "Automated severity triage by Google Gemini.",
        recommendedActions: data.recommended_actions || [
          data.suggested_action || "Inspect affected equipment.",
        ],
      };

      setAnalysis({
        category: normCategory,
        priority: normPriority,
        rawCategory: data.category || "Other",
        rawPriority: data.priority || "Medium",
        summary: structuredObj.summary,
        suggested_action:
          data.suggested_action ||
          data.recommended_actions?.[0] ||
          "Inspect affected equipment.",
        recommended_actions: structuredObj.recommendedActions,
        urgency_rationale: structuredObj.urgencyReason,
        confidence: structuredObj.confidence,
        source: data.source,
      });

      if (onAnalysisReady) {
        onAnalysisReady(structuredObj);
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to analyze with Gemini API");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-gradient-to-br from-indigo-50/80 via-blue-50/50 to-white p-4 rounded-xl border border-indigo-200/90 shadow-sm space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow-sm">
            <Cpu className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
              <span>Google Gemini AI Triage Assistant</span>
              <span className="text-[10px] bg-indigo-100 text-indigo-700 px-1.5 py-0.2 rounded font-semibold">
                Server-Side API
              </span>
            </h4>
            <p className="text-[11px] text-slate-500">
              Auto-classify category, assess safety severity, and suggest repairs
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={runAiAnalysis}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold rounded-lg shadow-sm transition-all"
        >
          {loading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Analyzing...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              <span>Analyze with Gemini</span>
            </>
          )}
        </button>
      </div>

      {errorMsg && (
        <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Analysis Results Display */}
      {analysis && (
        <div className="bg-white p-4 rounded-xl border border-indigo-200 space-y-3 text-xs animate-in fade-in duration-300">
          <div className="flex items-center justify-between flex-wrap gap-2 pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <span className="text-slate-500 font-medium">Suggested Category:</span>
              <span className="font-bold text-indigo-900 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100">
                {analysis.rawCategory}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-slate-500 font-medium">Suggested Priority:</span>
              <span
                className={`font-bold uppercase px-2 py-0.5 rounded text-[11px] ${
                  analysis.priority === "critical"
                    ? "bg-red-50 text-red-700 border border-red-200"
                    : analysis.priority === "high"
                    ? "bg-orange-50 text-orange-700 border border-orange-200"
                    : "bg-blue-50 text-blue-700 border border-blue-200"
                }`}
              >
                {analysis.rawPriority}
              </span>
            </div>
          </div>

          <div>
            <span className="text-slate-500 font-medium block mb-0.5">
              1-Sentence Summary:
            </span>
            <p className="font-semibold text-slate-900 bg-slate-50 p-2 rounded-lg border border-slate-100">
              {analysis.summary}
            </p>
          </div>

          <div>
            <span className="text-slate-500 font-medium block mb-0.5">
              Primary Suggested Solution:
            </span>
            <p className="font-medium text-emerald-900 bg-emerald-50/70 p-2 rounded-lg border border-emerald-100">
              {analysis.suggested_action}
            </p>
          </div>

          {analysis.recommended_actions && analysis.recommended_actions.length > 1 && (
            <div>
              <span className="text-slate-500 font-medium block mb-1">
                Technician Action Steps:
              </span>
              <ul className="list-disc list-inside space-y-1 text-slate-700 text-[11px]">
                {analysis.recommended_actions.map((act, i) => (
                  <li key={i}>{act}</li>
                ))}
              </ul>
            </div>
          )}

          {analysis.urgency_rationale && (
            <p className="text-[11px] text-slate-500 italic">
              <strong>Risk Context:</strong> {analysis.urgency_rationale}
            </p>
          )}

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
            <span className="text-[10px] text-slate-400">
              Source: {analysis.source === "gemini_api" ? "Google Gemini 3.8 Flash" : "Campus AI Engine"}
            </span>
            <button
              type="button"
              onClick={() =>
                onApply(analysis.category, analysis.priority, {
                  suggestedCategory: analysis.category,
                  suggestedPriority: analysis.priority,
                  confidence: analysis.confidence || 0.95,
                  summary: analysis.summary,
                  urgencyReason:
                    analysis.urgency_rationale ||
                    "Automated severity triage by Google Gemini.",
                  recommendedActions: analysis.recommended_actions,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-xs transition-colors shadow-sm"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Apply Suggestions to Form</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
