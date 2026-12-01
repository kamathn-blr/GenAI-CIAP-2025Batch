'use client';

import { useEffect, useRef, useState } from 'react';
import type { AssistantResult } from '@/lib/assistant';

type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
};

const QUICK_PROMPTS = [
  'Summarize this lesson',
  'Give me a hint for the exercise',
  'How do I create an account on Curio?',
];

export function CourseHelper({
  courseId,
  lessonId,
  source = 'public',
}: {
  courseId: string;
  lessonId: string;
  source?: 'public' | 'classroom';
}) {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const nextId = useRef(0);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  async function askQuestion(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || loading) return;

    nextId.current += 1;
    const userMsg: ChatMessage = {
      id: `u-${nextId.current}`,
      role: 'user',
      text: trimmed,
    };

    setMessages(prev => [...prev, userMsg]);
    setQuestion('');
    setError('');
    setLoading(true);

    try {
      const response = await fetch('/api/v1/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          courseId,
          lessonId,
          source,
        }),
      });

      const payload = await response.json();
      if (!response.ok || !payload?.data) {
        setError(payload?.error?.message ?? 'Could not get a reply. Please try again.');
        return;
      }

      const data = payload.data as AssistantResult;
      nextId.current += 1;
      setMessages(prev => [
        ...prev,
        {
          id: `a-${nextId.current}`,
          role: 'assistant',
          text: data.reply,
        },
      ]);
    } catch {
      setError('Network error while contacting the study assistant.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="assistant-fab"
        aria-expanded={open}
        aria-controls="study-assistant-drawer"
        aria-label={open ? 'Close study assistant' : 'Open study assistant'}
        onClick={() => setOpen(prev => !prev)}
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      </button>

      {open && (
        <aside
          id="study-assistant-drawer"
          className="assistant-drawer"
          aria-labelledby="course-helper-title"
        >
          <div className="assistant-header">
            <div>
              <p className="eyebrow">CURIO STUDY ASSISTANT</p>
              <h2 id="course-helper-title">Ask about this lesson</h2>
            </div>
            <button
              type="button"
              className="assistant-close"
              aria-label="Close study assistant"
              onClick={() => setOpen(false)}
            >
              ×
            </button>
          </div>
          <p className="small">
            Ask about concepts in this lesson, exercise hints, or how to use Curio.
          </p>

          <div className="assistant-chips" role="group" aria-label="Quick study questions">
            {QUICK_PROMPTS.map(prompt => (
              <button
                key={prompt}
                type="button"
                className="assistant-chip"
                disabled={loading}
                onClick={() => askQuestion(prompt)}
              >
                {prompt}
              </button>
            ))}
          </div>

          <div className="assistant-thread" role="log" aria-live="polite">
            {messages.length === 0 ? (
              <p className="small muted">Ask a question below or pick a quick prompt above.</p>
            ) : (
              messages.map(msg => (
                <div
                  key={msg.id}
                  className={`assistant-msg ${
                    msg.role === 'user' ? 'assistant-msg-user' : 'assistant-msg-bot'
                  }`}
                >
                  <span className="assistant-sender">
                    {msg.role === 'user' ? 'You' : 'Study Assistant'}
                  </span>
                  <p className="assistant-text">{msg.text}</p>
                </div>
              ))
            )}
          </div>

          <form
            className="assistant-form"
            onSubmit={event => {
              event.preventDefault();
              void askQuestion(question);
            }}
          >
            <label htmlFor="course-question" className="sr-only">
              Ask a question about this lesson or using Curio
            </label>
            <textarea
              id="course-question"
              value={question}
              maxLength={500}
              rows={2}
              disabled={loading}
              onChange={event => setQuestion(event.target.value)}
              placeholder="Ask about this lesson, exercise hint, or how to use Curio…"
              className="field-input"
            />
            <div className="assistant-actions">
              <button className="button secondary" type="submit" disabled={loading || !question.trim()}>
                {loading ? 'Thinking…' : 'Ask assistant'}
              </button>
              {messages.length > 0 && (
                <button
                  type="button"
                  className="nav-button-link small"
                  onClick={() => {
                    setMessages([]);
                    setError('');
                  }}
                >
                  Clear chat
                </button>
              )}
            </div>
            {error && (
              <p role="alert" className="form-status form-error">
                {error}
              </p>
            )}
          </form>
        </aside>
      )}
    </>
  );
}
