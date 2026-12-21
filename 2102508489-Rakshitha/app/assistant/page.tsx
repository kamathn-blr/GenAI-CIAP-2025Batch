"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight, Bot, HeartPulse, Loader2, Send, Sparkles, User,
} from "lucide-react";
import { requestJson } from "@/lib/client-api";

type Message = { role: "user" | "model"; parts: string; ts: string };

const SUGGESTIONS = [
  "What are common side effects of blood pressure medications?",
  "How should I take my morning medications?",
  "What foods should I avoid with anticoagulants?",
  "How can I improve my medication adherence?",
  "What should I do if I miss a dose?",
];

export default function AssistantPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [includeContext, setIncludeContext] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function sendMessage(text?: string) {
    const content = (text ?? input).trim();
    if (!content || loading) return;

    const userMsg: Message = { role: "user", parts: content, ts: new Date().toISOString() };
    const updated = [...messages, userMsg];
    setMessages(updated);
    setInput("");
    setLoading(true);

    try {
      const data = await requestJson<{ reply?: string; error?: string }>("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: updated.map((m) => ({ role: m.role, parts: m.parts })),
          includeContext,
        }),
      });
      setMessages((prev) => [
        ...prev,
        { role: "model", parts: data.reply ?? data.error ?? "No response", ts: new Date().toISOString() },
      ]);
    } catch (requestError) {
      setMessages((prev) => [
        ...prev,
        {
          role: "model",
          parts: requestError instanceof Error ? requestError.message : "Connection error. Please try again.",
          ts: new Date().toISOString(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function handleKey(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  }

  // Render markdown-ish text (bold + bullets)
  function renderText(text: string) {
    return text.split("\n").map((line, i) => {
      const bold = line.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
      const bullet = bold.startsWith("- ") || bold.startsWith("• ");
      return (
        <span key={i} className={bullet ? "ai-bullet" : "ai-line"} dangerouslySetInnerHTML={{ __html: bullet ? bold.slice(2) : bold }} />
      );
    });
  }

  return (
    <div className="content assistant-page">
      {/* Header */}
      <section className="page-header">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" />POWERED BY GEMINI</div>
          <h1>AI Health Assistant</h1>
          <p>Ask general health questions, get help with your medication schedule, or understand your appointments.</p>
        </div>
        <div className="assistant-context-toggle">
          <label className="toggle-label">
            <input type="checkbox" checked={includeContext} onChange={(e) => setIncludeContext(e.target.checked)} />
            <span className="toggle-track"><span className="toggle-thumb" /></span>
            Share my schedule with AI
          </label>
        </div>
      </section>

      {/* Disclaimer */}
      <div className="ai-disclaimer">
        <HeartPulse size={15} />
        <p>HealthMate AI provides general health information only. Always consult your doctor for medical decisions.</p>
      </div>

      {/* Chat window */}
      <div className="chat-window">
        {messages.length === 0 && (
          <div className="chat-welcome">
            <div className="chat-welcome-icon"><Sparkles size={28} /></div>
            <h3>How can I help you today?</h3>
            <p>Ask me anything about your health, medications, or appointments.</p>
            <div className="suggestions">
              {SUGGESTIONS.map((s) => (
                <button key={s} className="suggestion-chip" onClick={() => sendMessage(s)}>
                  {s} <ArrowUpRight size={13} />
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="chat-messages">
          {messages.map((msg, i) => (
            <div key={i} className={`chat-bubble chat-${msg.role}`}>
              <div className="bubble-avatar">
                {msg.role === "user" ? <User size={16} /> : <Bot size={16} />}
              </div>
              <div className="bubble-body">
                <div className="bubble-text">{renderText(msg.parts)}</div>
                <span className="bubble-time">
                  {new Date(msg.ts).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                </span>
              </div>
            </div>
          ))}
          {loading && (
            <div className="chat-bubble chat-model">
              <div className="bubble-avatar"><Bot size={16} /></div>
              <div className="bubble-body">
                <div className="typing-dots"><span /><span /><span /></div>
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Input */}
      <div className="chat-input-row">
        <textarea
          id="ai-chat-input"
          className="chat-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKey}
          placeholder="Ask a health question… (Enter to send, Shift+Enter for new line)"
          rows={1}
          disabled={loading}
        />
        <button
          id="ai-send-btn"
          className="chat-send-btn"
          onClick={() => sendMessage()}
          disabled={loading || !input.trim()}
          aria-label="Send message"
        >
          {loading ? <Loader2 size={20} className="spin" /> : <Send size={20} />}
        </button>
      </div>
    </div>
  );
}
