'use client';

import { useState } from 'react';
import type { PublicQuizQuestion, QuizCheckResult } from '@/lib/quizzes';

export function LessonQuiz({
  courseId,
  lessonId,
  source = 'public',
  questions,
}: {
  courseId: string;
  lessonId: string;
  source?: 'public' | 'classroom';
  questions: PublicQuizQuestion[];
}) {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<QuizCheckResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (questions.length === 0) return null;

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (loading) return;
    if (Object.keys(answers).length < questions.length) {
      setError('Select an answer for every question before checking.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const response = await fetch('/api/v1/quizzes/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId, lessonId, source, answers }),
      });
      const payload = await response.json();
      if (!response.ok || !payload?.data) {
        setError(payload?.error?.message ?? 'Could not check your quiz right now.');
        return;
      }
      setResult(payload.data as QuizCheckResult);
    } catch {
      setError('Network error while checking your quiz.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="lesson-quiz" aria-labelledby="lesson-quiz-title">
      <p className="eyebrow">QUICK CHECK</p>
      <h2 id="lesson-quiz-title">Lesson quiz</h2>
      <p className="small">
        Test your understanding of this lesson before moving on.
      </p>

      <form onSubmit={handleSubmit} className="quiz-form">
        {questions.map((question, qIdx) => {
          const feedback = result?.results.find(r => r.id === question.id);
          return (
            <fieldset key={question.id} className="quiz-question">
              <legend>
                {qIdx + 1}. {question.prompt}
              </legend>
              <div className="quiz-options">
                {question.options.map((option, optIdx) => {
                  const checked = answers[question.id] === optIdx;
                  return (
                    <label
                      key={optIdx}
                      className={`quiz-option${checked ? ' quiz-option-selected' : ''}`}
                    >
                      <input
                        type="radio"
                        name={`quiz-${question.id}`}
                        checked={checked}
                        onChange={() => {
                          setAnswers(prev => ({ ...prev, [question.id]: optIdx }));
                          setResult(null);
                          setError('');
                        }}
                      />
                      <span>{option}</span>
                    </label>
                  );
                })}
              </div>
              {feedback ? (
                <p
                  role="status"
                  className={`form-status ${feedback.correct ? 'form-success' : 'form-error'}`}
                >
                  <strong>{feedback.correct ? 'Correct.' : 'Not quite.'}</strong>{' '}
                  {feedback.explanation}
                </p>
              ) : null}
            </fieldset>
          );
        })}

        <div className="quiz-actions">
          <button type="submit" className="button secondary" disabled={loading}>
            {loading ? 'Checking…' : result ? 'Check again' : 'Check answers'}
          </button>
          {result ? (
            <span className="small" role="status">
              Score: <strong>{result.score} of {result.total}</strong> correct
            </span>
          ) : null}
        </div>

        {error ? (
          <p role="alert" className="form-status form-error">
            {error}
          </p>
        ) : null}
      </form>
    </section>
  );
}
