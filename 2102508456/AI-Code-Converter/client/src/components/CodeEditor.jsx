import React, { useState, useRef, useEffect } from 'react';
import Editor from '@monaco-editor/react';

export default function CodeEditor({
  language,
  value,
  onChange,
  theme = 'vs-dark',
  placeholder = 'Type or paste code here...',
  readOnly = false,
  height = 420,
}) {
  const [monacoLoaded, setMonacoLoaded] = useState(false);
  const [useFallback, setUseFallback] = useState(false);
  const textareaRef = useRef(null);

  // If Monaco doesn't load within 3 seconds, offer/enable fallback seamlessly
  useEffect(() => {
    const timer = setTimeout(() => {
      if (!monacoLoaded) {
        setUseFallback(true);
      }
    }, 2800);
    return () => clearTimeout(timer);
  }, [monacoLoaded]);

  // Handle Tab key in fallback textarea (indent with 4 spaces)
  const handleKeyDown = (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const start = e.target.selectionStart;
      const end = e.target.selectionEnd;
      const newValue = value.substring(0, start) + '    ' + value.substring(end);
      onChange(newValue);
      setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.selectionStart = textareaRef.current.selectionEnd = start + 4;
        }
      }, 0);
    }
  };

  const lines = value ? value.split('\n') : [''];
  const lineCount = Math.max(lines.length, 18);

  return (
    <div className="relative w-full overflow-hidden flex flex-col" style={{ height }}>
      {/* Editor switcher toggle in corner */}
      <div className="absolute top-2 right-4 z-20 opacity-40 hover:opacity-100 transition-opacity flex items-center gap-2">
        <button
          type="button"
          onClick={() => setUseFallback((prev) => !prev)}
          className="text-[10px] px-2 py-0.5 rounded bg-slate-800/90 hover:bg-slate-700 text-slate-300 border border-slate-700/60 font-mono"
          title="Switch between Monaco IDE and Fast Code Editor"
        >
          {useFallback ? '⚡ Fast Editor' : '💻 Monaco IDE'}
        </button>
      </div>

      {!useFallback ? (
        <Editor
          height={`${height}px`}
          language={language}
          value={value}
          onChange={(v) => onChange(v || '')}
          theme={theme === 'light' ? 'light' : 'vs-dark'}
          onMount={() => setMonacoLoaded(true)}
          loading={
            <div className="flex flex-col items-center justify-center h-full gap-2 text-slate-500 font-mono text-xs">
              <div className="w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
              <span>Initializing Monaco Editor...</span>
              <button
                onClick={() => setUseFallback(true)}
                className="mt-2 text-indigo-400 hover:text-indigo-300 underline text-[11px]"
              >
                Click here for instant Fast Editor
              </button>
            </div>
          }
          options={{
            fontSize: 13,
            fontFamily: "'Fira Code', 'JetBrains Mono', Consolas, monospace",
            fontLigatures: true,
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            lineNumbers: 'on',
            readOnly,
            wordWrap: 'on',
            padding: { top: 12, bottom: 12 },
          }}
        />
      ) : (
        /* Fallback Fast Code Editor (Zero CDN dependency, 100% infallible) */
        <div className="flex-1 w-full h-full flex overflow-hidden font-mono text-xs bg-slate-950/70 border-t border-slate-800/60">
          {/* Line Numbers */}
          <div className="select-none bg-slate-900/60 text-slate-600 px-3 py-3 text-right border-r border-slate-800/50 flex flex-col min-w-[42px]">
            {Array.from({ length: lineCount }).map((_, i) => (
              <span key={i} className="leading-5 h-5">
                {i + 1}
              </span>
            ))}
          </div>

          {/* Editable Textarea */}
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            readOnly={readOnly}
            placeholder={placeholder}
            spellCheck={false}
            className="flex-1 h-full w-full bg-transparent text-slate-200 placeholder-slate-600 p-3 leading-5 resize-none outline-none font-mono whitespace-pre overflow-auto selection:bg-indigo-600/40"
          />
        </div>
      )}
    </div>
  );
}
