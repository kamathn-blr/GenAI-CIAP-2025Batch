import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { v1Api } from '../services/api';
import { Sparkles, Brain, AlertCircle, ArrowRight, ExternalLink, LogIn } from 'lucide-react';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import toast from 'react-hot-toast';

export default function AiTutorPage() {
  const { isAuthenticated } = useAuth();
  const [prompt, setPrompt] = useState('');
  const [subject, setSubject] = useState('');
  const [topic, setTopic] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [unconfiguredNotice, setUnconfiguredNotice] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      toast.error('Please log in with your student account to consult the AI academic tutor.');
      return;
    }
    if (!prompt.trim()) return;

    try {
      setLoading(true);
      setResult(null);
      setUnconfiguredNotice(null);

      const res = await v1Api.tutor({
        prompt: prompt.trim(),
        subject: subject.trim() || undefined,
        topic: topic.trim() || undefined,
      });
      if (res.success && res.answer) {
        setResult(res.answer);
      }
    } catch (err) {
      if (err.message.includes('GEMINI_API_KEY') || err.message.includes('not configured')) {
        setUnconfiguredNotice(err.message);
      } else {
        toast.error(err.message || 'AI request failed');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Header */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-3xl p-6 sm:p-8 mb-8 shadow-xl">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-lime-400/10 text-lime-400 text-xs font-bold mb-3 border border-lime-400/20">
          <Sparkles className="w-3.5 h-3.5" />
          Google Gemini 2.5 Flash Academic Engine
        </div>
        <h1 className="text-2xl sm:text-3xl font-black text-white">AI Study Assistant</h1>
        <p className="text-xs sm:text-sm text-zinc-400 mt-1 max-w-xl">
          Get real pedagogical breakdowns, algorithm walkthroughs, and exam preparation insights on your course subjects.
        </p>
      </div>

      {/* Unconfigured API Notice */}
      {unconfiguredNotice && (
        <div className="p-6 bg-zinc-950 border border-amber-500/30 rounded-3xl mb-8">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-white">Gemini API Key Required</h3>
              <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                {unconfiguredNotice}
              </p>
              <div className="mt-4 p-4 rounded-xl bg-zinc-900 border border-zinc-800 font-mono text-xs text-zinc-300">
                <p className="text-zinc-500"># In backend/.env:</p>
                <p className="text-lime-400 font-bold">GEMINI_API_KEY=AIzaSy...</p>
              </div>
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 mt-4 text-xs font-bold text-lime-400 hover:underline"
              >
                Obtain free API key from Google AI Studio <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Auth Banner */}
      {!isAuthenticated && (
        <div className="p-4 sm:p-5 bg-zinc-950 border border-zinc-800 rounded-2xl mb-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-lime-400/10 border border-lime-400/20 text-lime-400 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-white">Student Account Required</h4>
              <p className="text-[11px] text-zinc-400">Sign in to your student account to ask questions and generate AI academic study guides.</p>
            </div>
          </div>
          <Link
            to="/login"
            className="px-4 py-2 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl transition-all flex items-center gap-1.5 shrink-0"
          >
            <LogIn className="w-3.5 h-3.5" />
            Sign In
          </Link>
        </div>
      )}

      {/* Form */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-xl mb-8">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-zinc-300 mb-1.5">Subject / Course</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-4 py-2.5 text-xs bg-zinc-900 border border-zinc-800 rounded-xl text-white focus:border-lime-400"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-zinc-300 mb-1.5">Syllabus Topic</label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full px-4 py-2.5 text-xs bg-zinc-900 border border-zinc-800 rounded-xl text-white focus:border-lime-400"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-300 mb-1.5">Question / Concept to Explain *</label>
            <textarea
              rows={4}
              required
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Ask anything about your studies..."
              className="w-full px-4 py-2.5 text-xs bg-zinc-900 border border-zinc-800 rounded-xl text-white focus:border-lime-400 font-sans"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl shadow-md shadow-lime-400/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {loading ? 'Consulting Gemini Model...' : 'Get Academic Breakdown'}
            <ArrowRight className="w-4 h-4 stroke-[3]" />
          </button>
        </form>
      </div>

      {/* Loading state */}
      {loading && <LoadingSpinner text="Generating technical curriculum explanation..." />}

      {/* Result Display */}
      {result && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-xl">
          <div className="flex items-center gap-2 mb-4 pb-4 border-b border-zinc-800 text-xs font-bold text-lime-400">
            <Brain className="w-4 h-4" />
            <span>Curriculum Explanation</span>
          </div>
          <div className="prose prose-invert max-w-none text-xs text-zinc-300 leading-relaxed whitespace-pre-wrap font-sans">
            {result}
          </div>
        </div>
      )}
    </div>
  );
}
