import React, { useEffect, useRef } from 'react';
import { FiX, FiCopy, FiCheck } from 'react-icons/fi';
import { MdSwapHoriz } from 'react-icons/md';
import { useState } from 'react';

// Simple Markdown renderer for explanation text
function MarkdownText({ text }) {
  if (!text) return null;

  const lines = text.split('\n');
  const elements = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (!line.trim()) {
      elements.push(<div key={i} className="h-2" />);
      continue;
    }

    // Headings
    if (line.startsWith('#### ')) {
      elements.push(<h4 key={i} className="text-slate-200 font-bold text-sm mt-4 mb-1">{line.slice(5)}</h4>);
    } else if (line.startsWith('### ')) {
      elements.push(<h3 key={i} className="text-slate-100 font-bold text-base mt-4 mb-1">{line.slice(4)}</h3>);
    } else if (line.startsWith('## ')) {
      elements.push(<h2 key={i} className="text-white font-bold text-lg mt-4 mb-2">{line.slice(3)}</h2>);
    } else if (line.startsWith('**') && line.endsWith('**')) {
      elements.push(<p key={i} className="text-slate-200 font-semibold text-sm">{line.slice(2, -2)}</p>);
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      // Inline bold/code inside bullet
      const content = formatInline(line.slice(2));
      elements.push(
        <div key={i} className="flex items-start gap-2 my-0.5">
          <span className="text-indigo-400 mt-0.5 flex-shrink-0">•</span>
          <span className="text-slate-300 text-sm leading-relaxed">{content}</span>
        </div>
      );
    } else if (/^\d+\./.test(line)) {
      const content = formatInline(line.replace(/^\d+\.\s*/, ''));
      elements.push(
        <div key={i} className="flex items-start gap-2 my-0.5">
          <span className="text-indigo-400 mt-0.5 flex-shrink-0 font-mono text-xs">{line.match(/^\d+/)[0]}.</span>
          <span className="text-slate-300 text-sm leading-relaxed">{content}</span>
        </div>
      );
    } else if (line.startsWith('```')) {
      // Find end of code block
      let codeLines = [];
      let j = i + 1;
      while (j < lines.length && !lines[j].startsWith('```')) {
        codeLines.push(lines[j]);
        j++;
      }
      elements.push(
        <pre key={i} className="bg-slate-800/80 rounded-md p-3 my-2 overflow-x-auto text-xs font-mono text-slate-300 border border-slate-700/50">
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      i = j; // Skip past closing ```
    } else {
      elements.push(
        <p key={i} className="text-slate-300 text-sm leading-relaxed">
          {formatInline(line)}
        </p>
      );
    }
  }

  return <div className="space-y-1">{elements}</div>;
}

function formatInline(text) {
  // Bold **text**
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i} className="text-slate-100 font-semibold">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return <code key={i} className="bg-slate-700/60 text-indigo-300 rounded px-1 font-mono text-xs">{part.slice(1, -1)}</code>;
    }
    return part;
  });
}

export default function ResultModal({ title, content, optimizedCode, type, onClose, onUseOptimized }) {
  const [copied, setCopied] = useState(false);
  const overlayRef = useRef(null);

  useEffect(() => {
    const handleEsc = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  const handleCopyCode = async () => {
    if (!optimizedCode) return;
    await navigator.clipboard.writeText(optimizedCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      onClick={(e) => { if (e.target === overlayRef.current) onClose(); }}
    >
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <h2 className="text-white font-bold text-base">{title}</h2>
          <div className="flex items-center gap-2">
            {type === 'optimize' && optimizedCode && (
              <>
                <button onClick={handleCopyCode} className="btn-ghost text-xs py-1 px-2">
                  {copied ? <FiCheck size={12} className="text-emerald-400" /> : <FiCopy size={12} />}
                  {copied ? 'Copied!' : 'Copy Code'}
                </button>
                {onUseOptimized && (
                  <button onClick={onUseOptimized} className="btn-primary text-xs py-1.5 px-3">
                    <MdSwapHoriz size={14} />
                    Use Optimized Code
                  </button>
                )}
              </>
            )}
            <button onClick={onClose} className="btn-ghost p-1.5">
              <FiX size={16} />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {/* Show optimized code for optimize type */}
          {type === 'optimize' && optimizedCode && (
            <div>
              <h3 className="text-slate-200 font-semibold text-sm mb-2 flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block"></span>
                Optimized Code
              </h3>
              <pre className="bg-slate-800/80 rounded-xl p-4 overflow-x-auto text-xs font-mono text-slate-300 border border-slate-700/50 leading-relaxed max-h-64">
                <code>{optimizedCode}</code>
              </pre>
            </div>
          )}

          {/* Analysis / Explanation */}
          {content && (
            <div>
              {type === 'optimize' && <h3 className="text-slate-200 font-semibold text-sm mb-2 flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-indigo-400 inline-block"></span>Analysis & Improvements</h3>}
              <div className="bg-slate-800/40 rounded-xl p-5 border border-slate-700/40">
                <MarkdownText text={content} />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
