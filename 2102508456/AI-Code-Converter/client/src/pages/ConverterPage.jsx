import React, { useState, useRef, useEffect, useCallback } from 'react';
import CodeEditor from '../components/CodeEditor';
import {
  FiZap, FiCopy, FiDownload, FiTrash2, FiBook, FiCpu,
  FiCheck, FiAlertCircle, FiClock, FiX, FiRotateCcw, FiInfo
} from 'react-icons/fi';
import { MdSwapHoriz } from 'react-icons/md';
import { SiPython } from 'react-icons/si';
import { useApp } from '../context/AppContext';
import { useTheme } from '../context/ThemeContext';
import HistoryPanel from '../components/HistoryPanel';
import ResultModal from '../components/ResultModal';

const SAMPLE_JAVA = `import java.util.ArrayList;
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
        System.out.println("Fibonacci sequence: " + fib);
    }
}`;

const SAMPLE_PYTHON = `def bubble_sort(arr):
    n = len(arr)
    for i in range(n - 1):
        for j in range(n - 1 - i):
            if arr[j] > arr[j + 1]:
                arr[j], arr[j + 1] = arr[j + 1], arr[j]
    return arr

def main():
    numbers = [64, 34, 25, 12, 22, 11, 90]
    print(f"Original: {numbers}")
    sorted_arr = bubble_sort(numbers.copy())
    print(f"Sorted:   {sorted_arr}")

if __name__ == "__main__":
    main()`;

const MONACO_OPTIONS = {
  fontSize: 13,
  fontFamily: "'Fira Code', 'JetBrains Mono', Consolas, monospace",
  fontLigatures: true,
  minimap: { enabled: false },
  scrollBeyondLastLine: false,
  lineNumbers: 'on',
  glyphMargin: false,
  folding: true,
  lineDecorationsWidth: 8,
  renderLineHighlight: 'line',
  scrollbar: { vertical: 'auto', horizontal: 'auto', verticalScrollbarSize: 6, horizontalScrollbarSize: 6 },
  padding: { top: 12, bottom: 12 },
  wordWrap: 'on',
};

export default function ConverterPage() {
  const { theme } = useTheme();
  const { state, dispatch, apiRequest } = useApp();
  const {
    sourceLang, targetLang, sourceCode, convertedCode,
    isConverting, isExplaining, isOptimizing, error, successMsg,
    explanation, optimization,
  } = state;

  const [copied, setCopied] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [modal, setModal] = useState(null); // { type: 'explain'|'optimize', content }
  const outputEditorRef = useRef(null);

  // Show success messages temporarily
  useEffect(() => {
    if (successMsg) {
      const t = setTimeout(() => dispatch({ type: 'CLEAR_SUCCESS' }), 3000);
      return () => clearTimeout(t);
    }
  }, [successMsg]);

  const handleConvert = useCallback(async () => {
    if (!sourceCode.trim()) {
      dispatch({ type: 'SET_ERROR', payload: 'Please enter some code before converting.' });
      return;
    }
    dispatch({ type: 'SET_CONVERTING', payload: true });
    dispatch({ type: 'SET_CONVERTED_CODE', payload: '' });
    try {
      const data = await apiRequest('/api/convert', 'POST', { sourceCode, sourceLang, targetLang });
      dispatch({ type: 'SET_CONVERTED_CODE', payload: data.convertedCode });
      dispatch({ type: 'SET_CONVERTING', payload: false });
      dispatch({ type: 'SET_SUCCESS', payload: `✅ Conversion complete! (${data.modelUsed || 'Gemini'})` });
    } catch (err) {
      dispatch({ type: 'SET_ERROR', payload: err.message });
    }
  }, [sourceCode, sourceLang, targetLang, apiRequest, dispatch]);

  const handleExplain = useCallback(async (which) => {
    const code = which === 'source' ? sourceCode : convertedCode;
    const language = which === 'source' ? sourceLang : targetLang;
    if (!code.trim()) {
      dispatch({ type: 'SET_ERROR', payload: `No ${which} code to explain.` });
      return;
    }
    dispatch({ type: 'SET_EXPLAINING', payload: true });
    try {
      const data = await apiRequest('/api/explain', 'POST', { code, language });
      setModal({ type: 'explain', title: `Explanation: ${language.toUpperCase()} Code`, content: data.explanation });
      dispatch({ type: 'SET_EXPLAINING', payload: false });
    } catch (err) {
      dispatch({ type: 'SET_ERROR', payload: err.message });
    }
  }, [sourceCode, convertedCode, sourceLang, targetLang, apiRequest, dispatch]);

  const handleExplainConversion = useCallback(async () => {
    if (!sourceCode.trim() || !convertedCode.trim()) {
      dispatch({ type: 'SET_ERROR', payload: 'Both source code and converted code are required to explain the conversion process.' });
      return;
    }
    dispatch({ type: 'SET_EXPLAINING', payload: true });
    try {
      const data = await apiRequest('/api/explain', 'POST', {
        code: convertedCode,
        language: targetLang,
        sourceCode,
        sourceLang,
        mode: 'conversion',
      });
      setModal({
        type: 'explain',
        title: `Conversion Walkthrough: ${sourceLang.toUpperCase()} → ${targetLang.toUpperCase()}`,
        content: data.explanation,
      });
      dispatch({ type: 'SET_EXPLAINING', payload: false });
    } catch (err) {
      dispatch({ type: 'SET_ERROR', payload: err.message });
    }
  }, [sourceCode, convertedCode, sourceLang, targetLang, apiRequest, dispatch]);

  const handleOptimize = useCallback(async () => {
    const code = convertedCode || sourceCode;
    const language = convertedCode ? targetLang : sourceLang;
    if (!code.trim()) {
      dispatch({ type: 'SET_ERROR', payload: 'No code to optimize.' });
      return;
    }
    dispatch({ type: 'SET_OPTIMIZING', payload: true });
    try {
      const data = await apiRequest('/api/optimize', 'POST', { code, language });
      setModal({ type: 'optimize', title: `Optimized ${language.toUpperCase()} Code`, content: data.analysis, optimizedCode: data.optimizedCode });
      dispatch({ type: 'SET_OPTIMIZING', payload: false });
    } catch (err) {
      dispatch({ type: 'SET_ERROR', payload: err.message });
    }
  }, [sourceCode, convertedCode, sourceLang, targetLang, apiRequest, dispatch]);

  const handleCopy = useCallback(async () => {
    if (!convertedCode) return;
    try {
      await navigator.clipboard.writeText(convertedCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      dispatch({ type: 'SET_ERROR', payload: 'Failed to copy to clipboard.' });
    }
  }, [convertedCode]);

  const handleDownload = useCallback(() => {
    if (!convertedCode) return;
    const ext = targetLang === 'python' ? 'py' : 'java';
    const filename = targetLang === 'java' ? 'ConvertedCode.java' : 'converted_code.py';
    const blob = new Blob([convertedCode], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }, [convertedCode, targetLang]);

  const handleSwap = useCallback(() => {
    dispatch({ type: 'SWAP_LANGUAGES' });
  }, [dispatch]);

  const handleClear = useCallback(() => {
    dispatch({ type: 'CLEAR_EDITORS' });
  }, [dispatch]);

  const monacoTheme = theme === 'light' ? 'light' : 'vs-dark';

  const isLoading = isConverting || isExplaining || isOptimizing;

  return (
    <div className="max-w-full min-h-screen transition-colors duration-200">
      {/* Page Header */}
      <div className="border-b border-slate-800/60 bg-slate-900/40 px-4 sm:px-6 py-4">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-white">Code Converter</h1>
            <p className="text-slate-400 text-xs mt-0.5">AI-powered Java ↔ Python semantic translation</p>
          </div>

          {/* Action Toolbar */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => dispatch({ type: 'SET_SOURCE_CODE', payload: sourceLang === 'java' ? SAMPLE_JAVA : SAMPLE_PYTHON })}
              className="btn-ghost text-xs"
              title="Load sample code"
            >
              <FiInfo size={14} /> Sample
            </button>
            <button onClick={handleClear} className="btn-ghost text-xs" title="Clear all">
              <FiTrash2 size={14} /> Clear
            </button>
            <button onClick={() => setShowHistory(true)} className="btn-secondary text-xs px-3 py-2">
              <FiClock size={14} /> History
            </button>
            <button
              onClick={handleConvert}
              disabled={isLoading}
              className="btn-primary text-sm px-5 py-2.5"
            >
              {isConverting ? (
                <><Spinner /> Converting…</>
              ) : (
                <><FiZap size={15} /> Convert Code</>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Error / Success Banner */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-3">
        {error && (
          <div className="alert-error mb-3">
            <FiAlertCircle className="flex-shrink-0 mt-0.5" size={16} />
            <span className="flex-1">{error}</span>
            <button onClick={() => dispatch({ type: 'CLEAR_ERROR' })} className="ml-auto hover:text-red-100">
              <FiX size={14} />
            </button>
          </div>
        )}
        {successMsg && (
          <div className="alert-success mb-3">
            <FiCheck className="flex-shrink-0" size={16} />
            <span>{successMsg}</span>
          </div>
        )}
      </div>

      {/* Editor Area */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4">
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
          {/* Source Editor */}
          <div className="editor-panel" style={{ minHeight: 480 }}>
            <div className="panel-header">
              <div className="flex items-center gap-2">
                <LangBadge lang={sourceLang} />
                <span className="text-xs text-slate-500">INPUT</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => handleExplain('source')}
                  disabled={isLoading || !sourceCode.trim()}
                  className="btn-ghost text-xs py-1 px-2"
                  title="Explain this code"
                >
                  {isExplaining ? <Spinner /> : <FiBook size={13} />}
                  Explain
                </button>
                <LangSelector
                  value={sourceLang}
                  onChange={(v) => {
                    dispatch({ type: 'SET_SOURCE_LANG', payload: v });
                    if (v === targetLang) dispatch({ type: 'SET_TARGET_LANG', payload: v === 'java' ? 'python' : 'java' });
                  }}
                />
              </div>
            </div>
            <div className="flex-1 overflow-hidden" style={{ height: 420 }}>
              <CodeEditor
                language={sourceLang === 'java' ? 'java' : 'python'}
                value={sourceCode}
                onChange={(v) => dispatch({ type: 'SET_SOURCE_CODE', payload: v || '' })}
                theme={monacoTheme}
                height={420}
                placeholder={`// Enter or paste your ${sourceLang.toUpperCase()} source code here...\n// Or click "Sample" in the top bar to load a complete example.`}
              />
            </div>
          </div>

          {/* Swap Button (absolute center on xl screens) */}
          <div className="hidden xl:flex absolute left-1/2 top-1/2 transform -translate-x-1/2 z-10">
            {/* Intentionally hidden — we use the toolbar swap button */}
          </div>

          {/* Output Editor */}
          <div className="editor-panel relative" style={{ minHeight: 480 }}>
            {/* Loading overlay */}
            {isConverting && (
              <div className="absolute inset-0 z-10 bg-slate-900/80 backdrop-blur-sm flex flex-col items-center justify-center rounded-xl gap-4">
                <div className="w-12 h-12 border-3 border-indigo-500 border-t-transparent rounded-full animate-spin" style={{ borderWidth: 3 }}></div>
                <div className="text-center">
                  <p className="text-slate-200 font-semibold text-sm">AI Converting…</p>
                  <p className="text-slate-400 text-xs mt-1">Gemini is translating your code</p>
                </div>
              </div>
            )}
            <div className="panel-header">
              <div className="flex items-center gap-2">
                <LangBadge lang={targetLang} />
                <span className="text-xs text-slate-500">OUTPUT</span>
              </div>
              <div className="flex items-center gap-1.5">
                {/* Explain converted */}
                <button
                  onClick={() => handleExplain('converted')}
                  disabled={isLoading || !convertedCode.trim()}
                  className="btn-ghost text-xs py-1 px-2"
                  title="Explain converted code"
                >
                  <FiBook size={13} />
                  Explain
                </button>
                {/* Optimize */}
                <button
                  onClick={handleOptimize}
                  disabled={isLoading || (!sourceCode.trim() && !convertedCode.trim())}
                  className="btn-ghost text-xs py-1 px-2"
                  title="Optimize code with AI"
                >
                  {isOptimizing ? <Spinner /> : <FiCpu size={13} />}
                  Optimize
                </button>
                {/* Copy */}
                <button
                  onClick={handleCopy}
                  disabled={!convertedCode}
                  className="btn-ghost text-xs py-1 px-2"
                  title="Copy to clipboard"
                >
                  {copied ? <FiCheck size={13} className="text-emerald-400" /> : <FiCopy size={13} />}
                  {copied ? 'Copied!' : 'Copy'}
                </button>
                {/* Download */}
                <button
                  onClick={handleDownload}
                  disabled={!convertedCode}
                  className="btn-ghost text-xs py-1 px-2"
                  title="Download converted file"
                >
                  <FiDownload size={13} />
                </button>
                {/* Swap */}
                <button
                  onClick={handleSwap}
                  className="btn-ghost text-xs py-1 px-2"
                  title="Swap source and target"
                >
                  <MdSwapHoriz size={15} />
                </button>
                <LangSelector
                  value={targetLang}
                  onChange={(v) => {
                    dispatch({ type: 'SET_TARGET_LANG', payload: v });
                    if (v === sourceLang) dispatch({ type: 'SET_SOURCE_LANG', payload: v === 'java' ? 'python' : 'java' });
                  }}
                />
              </div>
            </div>
            <div className="flex-1 overflow-hidden" style={{ height: 420 }}>
              <CodeEditor
                language={targetLang === 'java' ? 'java' : 'python'}
                value={convertedCode}
                onChange={(v) => dispatch({ type: 'SET_CONVERTED_CODE', payload: v || '' })}
                theme={monacoTheme}
                height={420}
                placeholder={`// Converted ${targetLang.toUpperCase()} code will appear here after clicking "Convert Code"...\n// You can also type or edit code here directly.`}
              />
            </div>
          </div>
        </div>

        {/* Bottom Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 mt-4 p-4 card">
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => dispatch({ type: 'SET_SOURCE_CODE', payload: sourceLang === 'java' ? SAMPLE_JAVA : SAMPLE_PYTHON })}
              className="btn-secondary text-xs"
            >
              <FiRotateCcw size={13} /> Load Sample
            </button>
            <button onClick={handleSwap} className="btn-secondary text-xs">
              <MdSwapHoriz size={15} /> Swap Languages
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {convertedCode && (
              <button
                onClick={handleExplainConversion}
                disabled={isLoading}
                className="btn-secondary text-xs text-indigo-300 border-indigo-500/30"
                title="Explain the conversion process between source and target"
              >
                <FiBook size={13} />
                Explain Conversion
              </button>
            )}
            <button
              onClick={handleOptimize}
              disabled={isLoading || (!sourceCode.trim() && !convertedCode.trim())}
              className="btn-secondary text-xs"
            >
              {isOptimizing ? <Spinner /> : <FiCpu size={13} />}
              Optimize Code
            </button>
            <button
              onClick={handleConvert}
              disabled={isLoading}
              className="btn-primary text-sm"
            >
              {isConverting ? <><Spinner /> Converting…</> : <><FiZap size={15} /> Convert Code</>}
            </button>
          </div>
        </div>

        {/* Info bar */}
        {convertedCode && (
          <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-500 px-1">
            <span>
              Source: <span className="text-slate-300">{sourceCode.split('\n').length} lines</span>
            </span>
            <span>
              Output: <span className="text-slate-300">{convertedCode.split('\n').length} lines</span>
            </span>
            <span>
              Characters: <span className="text-slate-300">{convertedCode.length}</span>
            </span>
          </div>
        )}
      </div>

      {/* History Side Panel */}
      {showHistory && <HistoryPanel onClose={() => setShowHistory(false)} />}

      {/* Result Modal for Explanation / Optimization */}
      {modal && (
        <ResultModal
          title={modal.title}
          content={modal.content}
          optimizedCode={modal.optimizedCode}
          type={modal.type}
          onClose={() => setModal(null)}
          onUseOptimized={modal.type === 'optimize' && modal.optimizedCode ? () => {
            dispatch({ type: 'SET_CONVERTED_CODE', payload: modal.optimizedCode });
            setModal(null);
          } : undefined}
        />
      )}
    </div>
  );
}

function LangBadge({ lang }) {
  if (lang === 'java') {
    return (
      <span className="lang-badge-java flex items-center gap-1.5">
        <span className="text-orange-400 font-bold text-xs">☕</span> Java
      </span>
    );
  }
  return (
    <span className="lang-badge-python flex items-center gap-1.5">
      <SiPython size={12} /> Python
    </span>
  );
}

function LangSelector({ value, onChange }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="bg-slate-800/80 border border-slate-700/50 rounded-md text-slate-300 text-xs px-2 py-1.5 cursor-pointer focus:outline-none focus:ring-1 focus:ring-indigo-500"
    >
      <option value="java">Java</option>
      <option value="python">Python</option>
    </select>
  );
}

function Spinner() {
  return (
    <div className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin inline-block" />
  );
}
