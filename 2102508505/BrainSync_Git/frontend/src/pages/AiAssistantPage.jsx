import React, { useState } from 'react';
import api from '../services/api';
import { formatErrorMessage } from '../utils/errorHelper';
import {
  Sparkles,
  BookOpen,
  FileText,
  HelpCircle,
  Send,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  RefreshCw,
  Award,
} from 'lucide-react';
import toast from 'react-hot-toast';

export const AiAssistantPage = () => {
  const [activeTab, setActiveTab] = useState('explain'); // 'explain' | 'summarize' | 'quiz'

  // 1. Concept Explainer State
  const [question, setQuestion] = useState('');
  const [subject, setSubject] = useState('');
  const [context, setContext] = useState('');
  const [explaining, setExplaining] = useState(false);
  const [explanationResult, setExplanationResult] = useState(null);

  // 2. Notes Summarizer State
  const [notesText, setNotesText] = useState('');
  const [notesTitle, setNotesTitle] = useState('');
  const [notesSubject, setNotesSubject] = useState('');
  const [targetLength, setTargetLength] = useState('concise');
  const [summarizing, setSummarizing] = useState(false);
  const [summaryResult, setSummaryResult] = useState(null);

  // 3. Practice Quiz State
  const [quizTopic, setQuizTopic] = useState('');
  const [quizSubject, setQuizSubject] = useState('');
  const [quizCount, setQuizCount] = useState(3);
  const [generatingQuiz, setGeneratingQuiz] = useState(false);
  const [quizResult, setQuizResult] = useState(null);
  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [revealedAnswers, setRevealedAnswers] = useState({});

  const [copied, setCopied] = useState(false);

  // Copy helper
  const handleCopy = (text) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    toast.success('Copied to clipboard!');
    setTimeout(() => setCopied(false), 2000);
  };

  // Submit Explainer
  const handleExplain = async (e) => {
    e.preventDefault();
    if (!question.trim()) {
      toast.error('Please enter a question or topic to explain.');
      return;
    }
    try {
      setExplaining(true);
      setExplanationResult(null);
      const { data } = await api.post('/ai/explain', {
        question: question.trim(),
        subject,
        context: context.trim(),
      });
      if (data.success) {
        setExplanationResult(data.data);
      }
    } catch (err) {
      toast.error(formatErrorMessage(err, 'Failed to generate explanation.'));
    } finally {
      setExplaining(false);
    }
  };

  // Submit Summarizer
  const handleSummarize = async (e) => {
    e.preventDefault();
    if (!notesText.trim() || notesText.trim().length < 20) {
      toast.error('Please provide at least 20 characters of study notes to summarize.');
      return;
    }
    try {
      setSummarizing(true);
      setSummaryResult(null);
      const { data } = await api.post('/ai/summarize', {
        text: notesText.trim(),
        title: notesTitle.trim(),
        subject: notesSubject,
        target_length: targetLength,
      });
      if (data.success) {
        setSummaryResult(data.data);
      }
    } catch (err) {
      toast.error(formatErrorMessage(err, 'Failed to summarize notes.'));
    } finally {
      setSummarizing(false);
    }
  };

  // Submit Quiz Generator
  const handleGenerateQuiz = async (e) => {
    e.preventDefault();
    if (!quizTopic.trim()) {
      toast.error('Please enter a subject topic for the practice quiz.');
      return;
    }
    try {
      setGeneratingQuiz(true);
      setQuizResult(null);
      setSelectedAnswers({});
      setRevealedAnswers({});
      const { data } = await api.post('/ai/quiz', {
        topic: quizTopic.trim(),
        subject: quizSubject,
        count: quizCount,
      });
      if (data.success) {
        setQuizResult(data.data);
      }
    } catch (err) {
      toast.error(formatErrorMessage(err, 'Failed to generate practice quiz.'));
    } finally {
      setGeneratingQuiz(false);
    }
  };

  const handleSelectOption = (questionId, optionIndex) => {
    if (revealedAnswers[questionId]) return; // lock once checked
    setSelectedAnswers((prev) => ({ ...prev, [questionId]: optionIndex }));
  };

  const handleRevealAnswer = (questionId) => {
    setRevealedAnswers((prev) => ({ ...prev, [questionId]: true }));
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-indigo-900 via-indigo-800 to-purple-900 text-white p-6 sm:p-8 shadow-xl">
        <div className="absolute top-0 right-0 -mr-16 -mt-16 w-80 h-80 bg-purple-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-indigo-200 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-indigo-300" /> Powered by Google Gemini API (gemini-2.5-flash)
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              AI Academic Study Tutor
            </h1>
            <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
              Synthesize lecture notes, get step-by-step conceptual breakdowns, and test your readiness with adaptive practice quizzes.
            </p>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="mt-8 flex flex-wrap gap-2 border-t border-white/10 pt-4">
          <button
            onClick={() => setActiveTab('explain')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeTab === 'explain'
                ? 'bg-white text-indigo-900 shadow-md'
                : 'text-white/80 hover:bg-white/10'
            }`}
          >
            <HelpCircle className="w-4 h-4" /> Concept Explainer
          </button>
          <button
            onClick={() => setActiveTab('summarize')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeTab === 'summarize'
                ? 'bg-white text-indigo-900 shadow-md'
                : 'text-white/80 hover:bg-white/10'
            }`}
          >
            <FileText className="w-4 h-4" /> Notes Summarizer
          </button>
          <button
            onClick={() => setActiveTab('quiz')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeTab === 'quiz'
                ? 'bg-white text-indigo-900 shadow-md'
                : 'text-white/80 hover:bg-white/10'
            }`}
          >
            <Award className="w-4 h-4" /> Practice Quiz Generator
          </button>
        </div>
      </div>

      {/* TAB 1: CONCEPT EXPLAINER */}
      {activeTab === 'explain' && (
        <div className="space-y-6">
          <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-5">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Ask the Academic AI Tutor</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Enter any engineering concept, exam question, or algorithm to get step-by-step explanations and code.
              </p>
            </div>

            <form onSubmit={handleExplain} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Question / Problem Statement *
                  </label>
                  <input
                    type="text"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder="Ask anything about your studies..."
                    required
                    className="w-full px-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Subject / Course
                  </label>
                  <select
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full px-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800 bg-white"
                  >
                    <option value="">Select subject</option>
                    <option value="Operating Systems">Operating Systems</option>
                    <option value="Machine Learning">Machine Learning</option>
                    <option value="Distributed Systems">Distributed Systems</option>
                    <option value="Database Management">Database Management</option>
                    <option value="Computer Networks">Computer Networks</option>
                    <option value="Algorithms & Data Structures">Algorithms & Data Structures</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Additional Context / Specific Requirements (Optional)
                </label>
                <textarea
                  value={context}
                  onChange={(e) => setContext(e.target.value)}
                  rows={2}
                  className="w-full p-3 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={explaining}
                  className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-all shadow-md shadow-indigo-600/20 disabled:opacity-50 cursor-pointer"
                >
                  {explaining ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Analyzing with Gemini AI...
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      Explain Concept
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* Explanation Output */}
          {explanationResult && (
            <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-4 animate-in fade-in">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  <span className="text-xs font-bold text-slate-700">Tutor Explanation: {explanationResult.subject}</span>
                </div>
                <button
                  onClick={() => handleCopy(explanationResult.explanation)}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-indigo-600 font-semibold px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy Explanation'}
                </button>
              </div>

              <div className="prose prose-sm max-w-none text-slate-800 leading-relaxed whitespace-pre-line text-sm">
                {explanationResult.explanation}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: NOTES SUMMARIZER */}
      {activeTab === 'summarize' && (
        <div className="space-y-6">
          <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-5">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Lecture Notes & Cheatsheet Summarizer</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Paste raw notes, slide transcripts, or textbook chapters to distill high-yield takeaways and definitions.
              </p>
            </div>

            <form onSubmit={handleSummarize} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Document Title (Optional)
                  </label>
                  <input
                    type="text"
                    value={notesTitle}
                    onChange={(e) => setNotesTitle(e.target.value)}
                    className="w-full px-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Subject
                  </label>
                  <input
                    type="text"
                    value={notesSubject}
                    onChange={(e) => setNotesSubject(e.target.value)}
                    className="w-full px-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Summary Length
                  </label>
                  <select
                    value={targetLength}
                    onChange={(e) => setTargetLength(e.target.value)}
                    className="w-full px-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800 bg-white"
                  >
                    <option value="concise">Concise (Cheat-sheet format)</option>
                    <option value="detailed">Detailed (Comprehensive guide)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Paste Study Notes / Raw Text *
                </label>
                <textarea
                  value={notesText}
                  onChange={(e) => setNotesText(e.target.value)}
                  placeholder="Paste lecture text, formulas, or transcript here..."
                  rows={6}
                  required
                  className="w-full p-3 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={summarizing}
                  className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-all shadow-md shadow-indigo-600/20 disabled:opacity-50 cursor-pointer"
                >
                  {summarizing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Summarizing Notes...
                    </>
                  ) : (
                    <>
                      <FileText className="w-4 h-4" />
                      Generate Summary
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* Summary Output */}
          {summaryResult && (
            <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-4 animate-in fade-in">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="text-sm font-bold text-slate-800">{summaryResult.title} — Executive Summary</h3>
                <button
                  onClick={() => handleCopy(summaryResult.summary)}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-indigo-600 font-semibold px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy Summary'}
                </button>
              </div>

              <div className="prose prose-sm max-w-none text-slate-800 leading-relaxed whitespace-pre-line text-sm">
                {summaryResult.summary}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PRACTICE QUIZ GENERATOR */}
      {activeTab === 'quiz' && (
        <div className="space-y-6">
          <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-5">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Adaptive Practice Quiz Generator</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Generate exam-level multiple choice questions with verified answer keys and instant conceptual feedback.
              </p>
            </div>

            <form onSubmit={handleGenerateQuiz} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Topic to Test *
                  </label>
                  <input
                    type="text"
                    value={quizTopic}
                    onChange={(e) => setQuizTopic(e.target.value)}
                    required
                    className="w-full px-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Number of Questions
                  </label>
                  <select
                    value={quizCount}
                    onChange={(e) => setQuizCount(Number(e.target.value))}
                    className="w-full px-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800 bg-white"
                  >
                    <option value={3}>3 Questions</option>
                    <option value={5}>5 Questions</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={generatingQuiz}
                  className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-all shadow-md shadow-indigo-600/20 disabled:opacity-50 cursor-pointer"
                >
                  {generatingQuiz ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Generating Quiz with Gemini...
                    </>
                  ) : (
                    <>
                      <Award className="w-4 h-4" />
                      Generate Practice Quiz
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* Quiz Display & Interactive Feedback */}
          {quizResult && Array.isArray(quizResult.questions) && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900">
                  Practice Questions: {quizResult.topic}
                </h3>
                <span className="text-xs text-slate-500">{quizResult.questions.length} Questions</span>
              </div>

              {quizResult.questions.map((q, idx) => {
                const qKey = q.id || idx;
                const isRevealed = revealedAnswers[qKey];
                const selectedIdx = selectedAnswers[qKey];
                const isCorrect = selectedIdx === q.correctIndex;

                return (
                  <div key={qKey} className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-indigo-100 text-indigo-700 text-xs font-bold shrink-0">
                        {idx + 1}
                      </span>
                      <p className="flex-1 text-sm font-bold text-slate-900 leading-snug">{q.question}</p>
                    </div>

                    {/* Options */}
                    <div className="space-y-2 pl-9">
                      {q.options.map((opt, optIdx) => {
                        let optStyle = 'border-slate-200 hover:border-indigo-400 bg-white text-slate-700';

                        if (isRevealed) {
                          if (optIdx === q.correctIndex) {
                            optStyle = 'border-emerald-500 bg-emerald-50 text-emerald-900 font-bold';
                          } else if (selectedIdx === optIdx && !isCorrect) {
                            optStyle = 'border-rose-500 bg-rose-50 text-rose-900 line-through';
                          }
                        } else if (selectedIdx === optIdx) {
                          optStyle = 'border-indigo-600 bg-indigo-50 text-indigo-900 font-bold';
                        }

                        return (
                          <button
                            key={optIdx}
                            type="button"
                            disabled={isRevealed}
                            onClick={() => handleSelectOption(qKey, optIdx)}
                            className={`w-full text-left p-3 rounded-xl border text-xs sm:text-sm transition-all flex items-center justify-between cursor-pointer ${optStyle}`}
                          >
                            <span>{opt}</span>
                            {isRevealed && optIdx === q.correctIndex && (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Action & Explanation */}
                    <div className="pl-9 pt-2 flex items-center justify-between">
                      {!isRevealed ? (
                        <button
                          type="button"
                          disabled={selectedIdx === undefined}
                          onClick={() => handleRevealAnswer(qKey)}
                          className="px-4 py-2 rounded-xl bg-slate-900 text-white font-bold text-xs hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                        >
                          Check Answer
                        </button>
                      ) : (
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1 w-full">
                          <p className={`font-bold ${isCorrect ? 'text-emerald-700' : 'text-rose-700'}`}>
                            {isCorrect ? '✓ Correct Answer!' : '✗ Incorrect'}
                          </p>
                          <p className="text-slate-600 leading-relaxed">{q.explanation}</p>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default AiAssistantPage;
