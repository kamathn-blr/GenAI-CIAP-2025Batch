import React from 'react';
import { FiZap, FiCpu, FiBook, FiShield, FiClock, FiCode, FiArrowRight, FiGitBranch } from 'react-icons/fi';
import { MdSwapHoriz } from 'react-icons/md';
import { SiPython } from 'react-icons/si';
import { useApp } from '../context/AppContext';

const JAVA_SAMPLE = `import java.util.ArrayList;
import java.util.List;

public class FibonacciCalculator {
    public static List<Integer> fibonacci(int n) {
        List<Integer> result = new ArrayList<>();
        if (n <= 0) return result;
        result.add(0);
        if (n == 1) return result;
        result.add(1);
        for (int i = 2; i < n; i++) {
            int next = result.get(i-1) + result.get(i-2);
            result.add(next);
        }
        return result;
    }
    public static void main(String[] args) {
        List<Integer> fib = fibonacci(10);
        System.out.println("Fibonacci: " + fib);
    }
}`;

const PYTHON_SAMPLE = `def fibonacci(n):
    result = []
    if n <= 0:
        return result
    result.append(0)
    if n == 1:
        return result
    result.append(1)
    for i in range(2, n):
        result.append(result[-1] + result[-2])
    return result

if __name__ == "__main__":
    fib = fibonacci(10)
    print(f"Fibonacci: {fib}")`;

const features = [
  { icon: <FiCpu size={20} />, title: 'Gemini-Powered AI', desc: 'Uses Google Gemini API for precise, semantics-preserving code translation.', color: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20' },
  { icon: <MdSwapHoriz size={20} />, title: 'Bidirectional Conversion', desc: 'Convert Java → Python and Python → Java with equal precision.', color: 'text-purple-400 bg-purple-500/10 border-purple-500/20' },
  { icon: <FiBook size={20} />, title: 'Code Explanation', desc: 'Understand what the code does in plain English with educational breakdowns.', color: 'text-blue-400 bg-blue-500/10 border-blue-500/20' },
  { icon: <FiZap size={20} />, title: 'Code Optimization', desc: 'Receive idiomatic improvements while preserving all functionality.', color: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20' },
  { icon: <FiClock size={20} />, title: 'Conversion History', desc: 'All conversions are automatically saved and can be reloaded instantly.', color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' },
  { icon: <FiShield size={20} />, title: 'Secure REST API', desc: 'Production-grade API with HMAC webhooks and hashed API key authentication.', color: 'text-pink-400 bg-pink-500/10 border-pink-500/20' },
];

export default function HomePage({ setPage }) {
  const { dispatch } = useApp();

  const startConversion = (source, target) => {
    dispatch({ type: 'SET_SOURCE_LANG', payload: source });
    dispatch({ type: 'SET_TARGET_LANG', payload: target });
    dispatch({ type: 'SET_SOURCE_CODE', payload: source === 'java' ? JAVA_SAMPLE : PYTHON_SAMPLE });
    dispatch({ type: 'SET_CONVERTED_CODE', payload: '' });
    setPage('converter');
  };

  return (
    <div className="animated-gradient min-h-screen">
      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-20 pb-16 text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-xs font-semibold tracking-wide mb-6">
          <FiZap size={12} />
          POWERED BY GOOGLE GEMINI AI
        </div>

        <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight mb-6 leading-tight">
          <span className="text-white">AI Code</span>{' '}
          <span className="gradient-heading">Converter</span>
          <br />
          <span className="text-2xl sm:text-3xl lg:text-4xl text-slate-400 font-semibold">
            Java <span className="text-indigo-400">↔</span> Python
          </span>
        </h1>

        <p className="max-w-2xl mx-auto text-slate-400 text-lg leading-relaxed mb-8">
          Instantly convert between <span className="text-orange-400 font-semibold">Java</span> and{' '}
          <span className="text-blue-400 font-semibold">Python</span> using advanced generative AI.
          Preserves functionality, translates idioms, and delivers clean, executable code — in seconds.
        </p>

        {/* Conversion Direction Selection Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl mx-auto mb-8">
          <button
            onClick={() => startConversion('java', 'python')}
            className="card p-5 text-left border-slate-700/60 hover:border-indigo-500/60 hover:bg-slate-900/90 transition-all group cursor-pointer"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="lang-badge-java flex items-center gap-1.5"><span className="text-orange-400 font-bold text-xs">☕</span> Java</span>
              <MdSwapHoriz className="text-slate-500 group-hover:text-indigo-400 transition-colors" size={20} />
              <span className="lang-badge-python flex items-center gap-1.5"><SiPython size={12} /> Python</span>
            </div>
            <h3 className="text-white font-bold text-sm mb-1 group-hover:text-indigo-300">Java to Python Converter</h3>
            <p className="text-slate-400 text-xs leading-relaxed">Converts Java classes, streams, and types to idiomatic PEP 8 Python 3.</p>
            <div className="mt-3 text-xs text-indigo-400 font-semibold flex items-center gap-1 group-hover:translate-x-1 transition-transform">
              Convert Java Now <FiArrowRight size={12} />
            </div>
          </button>

          <button
            onClick={() => startConversion('python', 'java')}
            className="card p-5 text-left border-slate-700/60 hover:border-purple-500/60 hover:bg-slate-900/90 transition-all group cursor-pointer"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="lang-badge-python flex items-center gap-1.5"><SiPython size={12} /> Python</span>
              <MdSwapHoriz className="text-slate-500 group-hover:text-purple-400 transition-colors" size={20} />
              <span className="lang-badge-java flex items-center gap-1.5"><span className="text-orange-400 font-bold text-xs">☕</span> Java</span>
            </div>
            <h3 className="text-white font-bold text-sm mb-1 group-hover:text-purple-300">Python to Java Converter</h3>
            <p className="text-slate-400 text-xs leading-relaxed">Converts Python scripts, dicts, and functions to typed Java 17+ classes.</p>
            <div className="mt-3 text-xs text-purple-400 font-semibold flex items-center gap-1 group-hover:translate-x-1 transition-transform">
              Convert Python Now <FiArrowRight size={12} />
            </div>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-4 mb-16">
          <button
            onClick={() => setPage('converter')}
            className="btn-primary text-base px-6 py-3 shadow-xl shadow-indigo-500/30"
          >
            <FiCode size={18} />
            Open Workspace
            <FiArrowRight size={16} />
          </button>
          <button
            onClick={() => setPage('docs')}
            className="btn-secondary text-base px-6 py-3"
          >
            <FiBook size={18} />
            View API Docs
          </button>
        </div>

        {/* Live Preview Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 max-w-5xl mx-auto">
        <CodePreviewCard lang="Java" icon={<span className="text-orange-400 font-bold text-xs">☕</span>} code={JAVA_SAMPLE} badgeClass="lang-badge-java" />
          <CodePreviewCard lang="Python" icon={<SiPython className="text-blue-400" size={16} />} code={PYTHON_SAMPLE} badgeClass="lang-badge-python" />
        </div>

        {/* Arrow indicator */}
        <div className="flex items-center justify-center my-4">
          <div className="flex items-center gap-2 px-4 py-2 bg-slate-900/80 border border-slate-700/50 rounded-full text-slate-400 text-sm">
            <MdSwapHoriz className="text-indigo-400" size={18} />
            <span>Instant AI-powered bidirectional conversion</span>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="text-center mb-12">
          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-3">
            Everything you need for professional code conversion
          </h2>
          <p className="text-slate-400 max-w-xl mx-auto">
            Built for developers and students who need reliable, accurate, and fast language translation.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {features.map((f, i) => (
            <div key={i} className={`card p-5 hover:border-slate-700/80 transition-colors`}>
              <div className={`w-10 h-10 rounded-lg border flex items-center justify-center mb-4 ${f.color}`}>
                {f.icon}
              </div>
              <h3 className="text-white font-semibold text-sm mb-1.5">{f.title}</h3>
              <p className="text-slate-400 text-sm leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20">
        <div className="card bg-gradient-to-r from-indigo-900/40 to-purple-900/40 border-indigo-500/20 p-8 text-center rounded-2xl">
          <h2 className="text-2xl font-bold text-white mb-3">Ready to convert your first snippet?</h2>
          <p className="text-slate-400 mb-6 max-w-md mx-auto">
            No sign-up required. Enter your code, select languages, and get accurate AI-converted code instantly.
          </p>
          <button
            onClick={() => setPage('converter')}
            className="btn-primary text-base px-8 py-3 shadow-xl shadow-indigo-500/30"
          >
            <FiZap size={18} />
            Open Code Converter
          </button>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-800/60 py-8 text-center text-slate-500 text-sm">
        <div className="flex items-center justify-center gap-2 mb-2">
          <div className="w-5 h-5 rounded bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
            <MdSwapHoriz className="text-white" size={12} />
          </div>
          <span className="font-semibold text-slate-400">AI Code Converter</span>
        </div>
        <p>Built with React, Node.js, Express & Google Gemini API · CIA-P Project 2026</p>
      </footer>
    </div>
  );
}

function CodePreviewCard({ lang, icon, code, badgeClass }) {
  const lines = code.split('\n').slice(0, 14);
  return (
    <div className="card text-left overflow-hidden">
      <div className="panel-header">
        <div className="flex items-center gap-2">
          <span className={badgeClass}>
            {icon} {lang}
          </span>
        </div>
        <div className="flex gap-1.5">
          <div className="w-3 h-3 rounded-full bg-red-500/70"></div>
          <div className="w-3 h-3 rounded-full bg-yellow-500/70"></div>
          <div className="w-3 h-3 rounded-full bg-green-500/70"></div>
        </div>
      </div>
      <div className="p-4 font-mono text-xs leading-relaxed text-slate-300 bg-slate-900/50">
        {lines.map((line, i) => (
          <div key={i} className="flex gap-4">
            <span className="select-none text-slate-600 w-4 text-right flex-shrink-0">{i + 1}</span>
            <span className="whitespace-pre">{line}</span>
          </div>
        ))}
        {code.split('\n').length > 14 && (
          <div className="text-slate-600 mt-1">... ({code.split('\n').length - 14} more lines)</div>
        )}
      </div>
    </div>
  );
}
