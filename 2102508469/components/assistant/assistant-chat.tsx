"use client";

import * as React from "react";
import Link from "next/link";
import {
  Bot,
  ExternalLink,
  GitCompareArrows,
  Send,
  Sparkles,
  User,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { DataSourceIndicator } from "@/components/layout/data-source-indicator";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useCompare } from "@/components/providers/compare-context";
import type { NormalizedProduct } from "@/lib/types/product";
import { formatPrice, safeExternalUrl } from "@/lib/utils";

interface ChatTurn {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode?: "gemini" | "deterministic_fallback";
  dataMode?: "live" | "mixed" | "demo" | "unconfigured";
  provenanceNote?: string;
  recommendations?: {
    product: NormalizedProduct;
    reason: string;
    fitScore: number;
  }[];
  warnings?: string[];
}

const EXAMPLE_PROMPTS = [
  "Suggest the best smartphone under ₹25,000.",
  "Find me a laptop under ₹80,000 for programming and machine learning.",
  "Compare OnePlus 13R and iPhone 16 — which gives better value?",
  "Suggest headphones for studying and gaming.",
];

export function AssistantChat({
  geminiConfigured,
}: {
  geminiConfigured: boolean;
}) {
  const { addToCompare, isInCompare } = useCompare();
  const [input, setInput] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [conversationId, setConversationId] = React.useState<string | undefined>();
  const [turns, setTurns] = React.useState<ChatTurn[]>([]);
  const turnSeqRef = React.useRef(0);
  const nextTurnId = (prefix: string) => {
    turnSeqRef.current += 1;
    return `${prefix}-${turnSeqRef.current}`;
  };

  React.useEffect(() => {
    fetch("/api/assistant")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.activeConversationId) {
          setConversationId(data.activeConversationId);
        }
        if (Array.isArray(data?.messages) && data.messages.length > 0) {
          setTurns(
            data.messages.map(
              (m: {
                id: string;
                role: "user" | "assistant";
                content: string;
                mode?: "gemini" | "deterministic_fallback";
              }) => ({
                id: m.id,
                role: m.role,
                content: m.content,
                mode: m.mode,
              })
            )
          );
        }
      })
      .catch(() => {});
  }, []);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const userTurn: ChatTurn = {
      id: nextTurnId("user"),
      role: "user",
      content: trimmed,
    };

    setTurns((prev) => [...prev, userTurn]);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          conversationId,
        }),
      });
      const data = await res.json();
      if (data.conversationId) setConversationId(data.conversationId);

      const assistantTurn: ChatTurn = {
        id: nextTurnId("assistant"),
        role: "assistant",
        content: data.reply || data.error || "Unable to process request.",
        mode: data.mode,
        dataMode: data.dataMode,
        provenanceNote: data.provenanceNote,
        recommendations: data.recommendations,
        warnings: data.warnings,
      };
      setTurns((prev) => [...prev, assistantTurn]);
    } catch {
      setTurns((prev) => [
        ...prev,
        {
          id: nextTurnId("err"),
          role: "assistant",
          content: "Network error reaching the PriceWise Buying Assistant.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600/10 text-emerald-600 dark:text-emerald-400">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold">
              Grounded AI Buying Assistant
            </h2>
            <p className="text-xs text-muted-foreground">
              Extracts budget, use-case & brand preferences, retrieves catalog offers,
              and separates retrieved facts from evaluation.
            </p>
          </div>
        </div>
        {geminiConfigured ? (
          <Badge variant="success">Gemini API Active</Badge>
        ) : (
          <Badge variant="warning">
            Fallback Engine (GEMINI_API_KEY unconfigured)
          </Badge>
        )}
      </div>

      {turns.length === 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {EXAMPLE_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => sendMessage(prompt)}
              className="rounded-xl border border-border bg-card p-4 text-left text-sm transition hover:border-ring hover:bg-secondary/40 cursor-pointer"
            >
              <p className="font-medium">{prompt}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Click to ask PriceWise Assistant
              </p>
            </button>
          ))}
        </div>
      )}

      <div className="space-y-4">
        {turns.map((turn) => (
          <div
            key={turn.id}
            className={`flex gap-3 ${
              turn.role === "user" ? "justify-end" : "justify-start"
            }`}
          >
            {turn.role === "assistant" && (
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white">
                <Bot className="h-4 w-4" />
              </div>
            )}

            <div
              className={`max-w-3xl space-y-3 rounded-2xl border p-4 ${
                turn.role === "user"
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-card-foreground"
              }`}
            >
              {turn.role === "assistant" && (
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant={
                      turn.mode === "gemini" ? "success" : "warning"
                    }
                  >
                    {turn.mode === "gemini"
                      ? "Gemini 3.8 Flash"
                      : "Deterministic Fallback"}
                  </Badge>
                  {turn.dataMode && (
                    <DataSourceIndicator mode={turn.dataMode} compact />
                  )}
                  {turn.provenanceNote && (
                    <span className="text-[11px] text-muted-foreground">
                      {turn.provenanceNote}
                    </span>
                  )}
                </div>
              )}

              <div className="whitespace-pre-wrap text-sm leading-relaxed">
                {turn.content}
              </div>

              {turn.recommendations && turn.recommendations.length > 0 && (
                <div className="grid gap-3 pt-2 sm:grid-cols-2">
                  {turn.recommendations.map(({ product, reason, fitScore }) => {
                    const topOfferUrl = safeExternalUrl(
                      product.offers[0]?.productUrl
                    );
                    const compared = isInCompare(product.id);
                    return (
                      <Card
                        key={product.id}
                        className="flex flex-col justify-between p-3.5"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <Link
                              href={`/products/${encodeURIComponent(product.id)}`}
                              className="line-clamp-2 text-sm font-semibold hover:underline"
                            >
                              {product.name}
                            </Link>
                            <Badge variant="info" className="shrink-0">
                              Fit {fitScore}
                            </Badge>
                          </div>
                          <p className="mt-1 text-base font-bold text-emerald-600 dark:text-emerald-400">
                            {formatPrice(product.bestPrice, product.currency)}
                            {product.lowestPriceRetailer && (
                              <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                                at {product.lowestPriceRetailer}
                              </span>
                            )}
                          </p>
                          <p className="mt-1.5 text-xs text-muted-foreground">
                            {reason}
                          </p>
                        </div>

                        <div className="mt-3 flex items-center gap-2">
                          <Button size="sm" variant="default" className="flex-1" asChild>
                            <Link href={`/products/${encodeURIComponent(product.id)}`}>
                              Details
                            </Link>
                          </Button>
                          <Button
                            size="sm"
                            variant={compared ? "emerald" : "outline"}
                            onClick={() => addToCompare(product)}
                          >
                            <GitCompareArrows className="h-3.5 w-3.5" />
                          </Button>
                          {topOfferUrl && (
                            <Button size="sm" variant="outline" asChild>
                              <a
                                href={topOfferUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label="Visit store"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            </Button>
                          )}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>

            {turn.role === "user" && (
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-foreground">
                <User className="h-4 w-4" />
              </div>
            )}
          </div>
        ))}

        {loading && (
          <div className="flex items-center gap-3 text-sm text-muted-foreground">
            <Bot className="h-5 w-5 animate-pulse text-emerald-600" />
            <span>Searching products and evaluating verified offers...</span>
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        className="sticky bottom-4 flex gap-2 rounded-xl border border-border bg-card p-2 shadow-md"
      >
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about budgets, specs, comparisons, or whether to buy now..."
          className="border-0 shadow-none focus-visible:ring-0"
        />
        <Button type="submit" disabled={loading || !input.trim()}>
          <Send className="h-4 w-4" />
          Ask
        </Button>
      </form>
    </div>
  );
}
