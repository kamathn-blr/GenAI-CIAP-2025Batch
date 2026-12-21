"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  Bot,
  ExternalLink,
  Loader2,
  Maximize2,
  RotateCcw,
  Send,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useCompare } from "@/components/providers/compare-context";
import type { NormalizedProduct } from "@/lib/types/product";
import { formatPrice } from "@/lib/utils";

interface AssistantRecommendation {
  product: NormalizedProduct;
  reason: string;
  fitScore: number;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode?: "gemini" | "deterministic_fallback";
  provenanceNote?: string;
  warnings?: string[];
  recommendations?: AssistantRecommendation[];
}

const SUGGESTED_QUERIES = [
  "Find the best smartphone under ₹25,000",
  "Compare iPhone 16 and Samsung Galaxy S25",
  "Find the best laptop under ₹80,000",
  "Which retailer has the lowest price?",
  "Is this a good time to buy?",
];

const WELCOME_MESSAGE: ChatMessage = {
  id: "welcome",
  role: "assistant",
  content:
    "Hi! I am PriceWise AI. Ask me to find products within a budget, compare two models side by side, check which Indian store has the lowest verified price, or decide whether to buy now.",
  provenanceNote: "Grounded in live marketplace offers & price snapshots",
};

export function FloatingAssistant({
  geminiConfigured,
}: {
  geminiConfigured: boolean;
}) {
  const pathname = usePathname();
  const { items: compareItems } = useCompare();

  const [open, setOpen] = React.useState(false);
  const [messages, setMessages] = React.useState<ChatMessage[]>([
    WELCOME_MESSAGE,
  ]);
  const [input, setInput] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [conversationId, setConversationId] = React.useState<
    string | undefined
  >(undefined);
  const [historyLoaded, setHistoryLoaded] = React.useState(false);

  const msgCounterRef = React.useRef(1);
  const scrollEndRef = React.useRef<HTMLDivElement | null>(null);
  const inputRef = React.useRef<HTMLInputElement | null>(null);

  const activeProductId = React.useMemo(() => {
    if (!pathname.startsWith("/products/")) return null;
    const raw = pathname.slice("/products/".length).split("/")[0];
    return raw ? decodeURIComponent(raw) : null;
  }, [pathname]);

  const contextProductIds = React.useMemo(() => {
    const ids = new Set<string>();
    if (activeProductId) ids.add(activeProductId);
    for (const item of compareItems.slice(0, 3)) {
      ids.add(item.id);
    }
    return Array.from(ids).slice(0, 4);
  }, [activeProductId, compareItems]);

  // Scroll to bottom when messages update or drawer opens
  React.useEffect(() => {
    if (!open) return;
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, open, sending]);

  // Escape closes the assistant panel cleanly
  React.useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open]);

  const nextMsgId = (prefix: string) => {
    msgCounterRef.current += 1;
    return `${prefix}-${msgCounterRef.current}`;
  };

  const loadHistoryOnce = async () => {
    if (historyLoaded) return;
    setHistoryLoaded(true);
    try {
      const res = await fetch("/api/assistant");
      if (!res.ok) return;
      const data = (await res.json()) as {
        activeConversationId?: string | null;
        messages?: Array<{
          id: string;
          role: "user" | "assistant";
          content: string;
          mode?: "gemini" | "deterministic_fallback";
        }>;
      };
      if (data.activeConversationId) {
        setConversationId(data.activeConversationId);
      }
      if (Array.isArray(data.messages) && data.messages.length > 0) {
        setMessages([
          WELCOME_MESSAGE,
          ...data.messages.map((m) => ({
            id: m.id,
            role: m.role,
            content: m.content,
            mode: m.mode,
          })),
        ]);
      }
    } catch {
      // Non-blocking history check
    }
  };

  const handleToggleOpen = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      void loadHistoryOnce();
      window.setTimeout(() => {
        inputRef.current?.focus();
      }, 60);
    }
  };

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    const userMsg: ChatMessage = {
      id: nextMsgId("user"),
      role: "user",
      content: trimmed,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setSending(true);

    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          conversationId,
          productIds:
            contextProductIds.length > 0 ? contextProductIds : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to contact PriceWise AI.");
      }

      if (data.conversationId) {
        setConversationId(data.conversationId);
      }

      const assistantMsg: ChatMessage = {
        id: nextMsgId("assistant"),
        role: "assistant",
        content: data.reply,
        mode: data.mode,
        provenanceNote: data.provenanceNote,
        warnings: data.warnings,
        recommendations: data.recommendations,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: nextMsgId("error"),
          role: "assistant",
          content:
            err instanceof Error
              ? err.message
              : "Could not reach PriceWise AI right now. Please try again.",
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleResetChat = () => {
    setConversationId(undefined);
    setMessages([WELCOME_MESSAGE]);
  };

  // Dedicated full-page /assistant already renders the full workspace
  if (pathname === "/assistant") {
    return null;
  }

  return (
    <>
      {/* Chat Panel / Mobile Bottom Sheet */}
      {open && (
        <>
          <div
            className="fixed inset-0 z-40 bg-slate-900/25 backdrop-blur-[1px] sm:hidden"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <section
            aria-label="PriceWise AI Buying Assistant"
            className="fixed inset-x-3 bottom-3 top-14 z-50 flex flex-col overflow-hidden rounded-2xl border border-border bg-white shadow-2xl dark:bg-card sm:inset-auto sm:bottom-24 sm:right-6 sm:h-[min(600px,calc(100vh-7.5rem))] sm:w-[420px] sm:max-w-[calc(100vw-3rem)]"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-border bg-slate-50/90 px-4 py-3 dark:bg-secondary/40">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-600 text-white shadow-xs">
                  <Sparkles className="h-4 w-4" />
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold text-foreground">
                      PriceWise AI
                    </h2>
                    <Badge
                      variant={geminiConfigured ? "success" : "warning"}
                      className="px-1.5 py-0 text-[10px]"
                    >
                      {geminiConfigured ? "Gemini Live" : "Fallback"}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Live price comparison &amp; buying advice
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleResetChat}
                  title="New conversation"
                  aria-label="New conversation"
                  className="rounded-lg p-1.5 text-muted-foreground hover:bg-slate-200/70 hover:text-foreground dark:hover:bg-secondary cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
                <Link
                  href="/assistant"
                  onClick={() => setOpen(false)}
                  title="Open full AI workspace"
                  aria-label="Open full AI workspace"
                  className="rounded-lg p-1.5 text-muted-foreground hover:bg-slate-200/70 hover:text-foreground dark:hover:bg-secondary"
                >
                  <Maximize2 className="h-4 w-4" />
                </Link>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  title="Close assistant"
                  aria-label="Close PriceWise AI"
                  className="rounded-lg p-1.5 text-muted-foreground hover:bg-slate-200/70 hover:text-foreground dark:hover:bg-secondary cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {!geminiConfigured && (
              <div className="flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-3.5 py-2 text-[11px] text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Gemini API key not configured; running deterministic price
                  ranking fallback.
                </span>
              </div>
            )}

            {/* Message Thread */}
            <div className="flex-1 space-y-3.5 overflow-y-auto px-4 py-4">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex gap-2.5 ${
                    msg.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  {msg.role === "assistant" && (
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                      <Bot className="h-3.5 w-3.5" />
                    </div>
                  )}

                  <div
                    className={`max-w-[85%] space-y-2 rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                      msg.role === "user"
                        ? "bg-emerald-600 text-white"
                        : "border border-border bg-slate-50/70 text-foreground dark:bg-secondary/50"
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.content}</p>

                    {msg.provenanceNote && msg.role === "assistant" && (
                      <p className="border-t border-border/60 pt-1.5 text-[10px] text-muted-foreground">
                        {msg.provenanceNote}
                      </p>
                    )}

                    {msg.recommendations && msg.recommendations.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        {msg.recommendations.slice(0, 3).map((rec) => (
                          <div
                            key={rec.product.id}
                            className="rounded-xl border border-border bg-white p-2.5 dark:bg-card"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <Link
                                href={`/products/${encodeURIComponent(
                                  rec.product.id
                                )}`}
                                onClick={() => setOpen(false)}
                                className="line-clamp-2 text-xs font-semibold text-foreground hover:text-emerald-600"
                              >
                                {rec.product.name}
                              </Link>
                              <span className="shrink-0 text-xs font-bold text-emerald-600">
                                {formatPrice(rec.product.bestPrice)}
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] text-muted-foreground">
                              {rec.reason}
                            </p>
                            <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
                              <Link
                                href={`/products/${encodeURIComponent(
                                  rec.product.id
                                )}`}
                                onClick={() => setOpen(false)}
                                className="font-medium text-emerald-600 hover:underline"
                              >
                                Compare offers →
                              </Link>
                              {rec.product.offers[0]?.productUrl && (
                                <a
                                  href={rec.product.offers[0].productUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                                >
                                  <span>
                                    {rec.product.lowestPriceRetailer || "Store"}
                                  </span>
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {msg.role === "user" && (
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 dark:bg-secondary dark:text-foreground">
                      <User className="h-3.5 w-3.5" />
                    </div>
                  )}
                </div>
              ))}

              {sending && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
                  <span>Checking live prices &amp; formulating advice...</span>
                </div>
              )}

              {/* Suggested Quick Prompts */}
              <div className="pt-1">
                <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Suggested questions
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {SUGGESTED_QUERIES.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={sending}
                      onClick={() => void sendMessage(prompt)}
                      className="rounded-full border border-border bg-white px-2.5 py-1 text-left text-[11px] text-foreground transition-colors hover:border-emerald-300 hover:bg-emerald-50 disabled:opacity-50 dark:bg-card dark:hover:bg-secondary cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>

              <div ref={scrollEndRef} />
            </div>

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage(input);
              }}
              className="flex items-center gap-2 border-t border-border bg-white p-3 dark:bg-card"
            >
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about prices, specs, or deals..."
                disabled={sending}
                aria-label="Message PriceWise AI"
                className="h-9 flex-1 rounded-full border border-border bg-slate-50 px-3.5 text-xs text-foreground placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:bg-background"
              />
              <Button
                type="submit"
                variant="emerald"
                size="icon"
                disabled={sending || !input.trim()}
                aria-label="Send message"
                className="h-9 w-9 rounded-full"
              >
                <Send className="h-3.5 w-3.5" />
              </Button>
            </form>
          </section>
        </>
      )}

      {/* Persistent Bottom-Right Circular Floating AI Button */}
      <div className="group fixed bottom-6 right-6 z-50">
        {!open && (
          <div className="pointer-events-none absolute bottom-1/2 right-[70px] translate-y-1/2 whitespace-nowrap rounded-lg border border-border bg-gray-900 px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-md transition-opacity group-hover:opacity-100">
            Ask PriceWise AI
          </div>
        )}
        <button
          type="button"
          onClick={handleToggleOpen}
          title="Ask PriceWise AI"
          aria-label="Ask PriceWise AI"
          aria-expanded={open}
          className="flex h-[60px] w-[60px] items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg ring-4 ring-emerald-600/15 transition-all hover:scale-105 hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/40 cursor-pointer"
        >
          {open ? (
            <X className="h-6 w-6" />
          ) : (
            <Sparkles className="h-6 w-6" />
          )}
        </button>
      </div>
    </>
  );
}
