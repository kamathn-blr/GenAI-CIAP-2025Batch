import { useState } from 'react';
import { Bot, Send, Sparkles, User, AlertCircle } from 'lucide-react';
import { api } from '../services/api.js';

const SUGGESTED_PROMPTS = [
  'Can I reduce this project’s cost?',
  'Suggest cheaper alternatives for the main components.',
  'Which components are most critical and cannot be skipped?',
  'Can I complete this project within ₹5,000?',
  'Explain how the core microcontroller and sensors work together.',
];

export default function AiAssistant({ project }) {
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content: project
        ? `Hi! I have loaded **${project.projectName}** (estimated at ₹${Number(
            project.estimate?.costSummary?.finalEstimatedCostInr ?? project.totalCostInr ?? 0
          ).toLocaleString('en-IN')}). Ask me how to cut costs, swap alternatives, or understand any component.`
        : 'Hi! Ask me anything about engineering components, INR budget optimization, or hardware alternatives.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function sendQuestion(text) {
    const q = (text ?? input).trim();
    if (!q || loading) return;

    setError('');
    setInput('');
    const nextHistory = [...messages, { role: 'user', content: q }];
    setMessages(nextHistory);
    setLoading(true);

    try {
      const res = await api.askAssistant({
        projectId: project?.id,
        question: q,
        projectContext: project
          ? {
              projectName: project.projectName,
              domain: project.domain,
              complexity: project.complexity,
              budgetInr: project.budgetInr,
              ...project.estimate,
            }
          : undefined,
        history: nextHistory.slice(-8),
      });

      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: res.data.answer },
      ]);
    } catch (err) {
      setError(err.message || 'Failed to get response from AI assistant.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70">
      <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Gemini Engineering Assistant
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Ask about cheaper parts, circuit roles, or budget cuts
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
          <Sparkles className="h-3 w-3" /> Context-Aware
        </span>
      </div>

      {/* Quick Prompt Chips */}
      <div className="flex flex-wrap gap-1.5 border-b border-zinc-100 bg-zinc-50/60 px-4 py-2.5 dark:border-zinc-800/80 dark:bg-zinc-950/40">
        {SUGGESTED_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={loading}
            onClick={() => sendQuestion(prompt)}
            className="rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-600 transition hover:border-indigo-300 hover:text-indigo-600 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-indigo-500/50 dark:hover:text-indigo-300"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Chat Messages */}
      <div className="max-h-96 space-y-3 overflow-y-auto p-4">
        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            {msg.role === 'assistant' && (
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white">
                <Bot className="h-4 w-4" />
              </div>
            )}
            <div
              className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                msg.role === 'user'
                  ? 'bg-zinc-900 text-white dark:bg-indigo-600'
                  : 'border border-zinc-200 bg-zinc-50 text-zinc-800 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200'
              }`}
            >
              {msg.content}
            </div>
            {msg.role === 'user' && (
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                <User className="h-4 w-4" />
              </div>
            )}
          </div>
        ))}

        {loading && (
          <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <div className="h-2 w-2 animate-pulse rounded-full bg-indigo-500" />
            Thinking with Gemini AI...
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Input Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendQuestion();
        }}
        className="flex items-center gap-2 border-t border-zinc-200 p-3 dark:border-zinc-800"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about cheaper alternatives, ₹5,000 budget feasibility, or wiring..."
          className="flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:bg-zinc-900"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          Ask
        </button>
      </form>
    </div>
  );
}
