import React, { useEffect, useState } from 'react';
import { FiX, FiClock, FiRotateCcw, FiTrash2, FiCode } from 'react-icons/fi';
import { SiPython } from 'react-icons/si';
import { MdSwapHoriz } from 'react-icons/md';
import { useApp } from '../context/AppContext';

function formatDate(dateStr) {
  try {
    return new Date(dateStr).toLocaleString('en-IN', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });
  } catch {
    return dateStr;
  }
}

export default function HistoryPanel({ onClose }) {
  const { state, dispatch, apiRequest } = useApp();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    setLoading(true);
    apiRequest('/api/history?limit=30')
      .then((data) => {
        dispatch({ type: 'SET_HISTORY', payload: data.history || [] });
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
  }, []);

  const handleLoad = (item) => {
    dispatch({ type: 'LOAD_FROM_HISTORY', payload: item });
    onClose();
  };

  const handleClear = async () => {
    if (!confirm('Clear all conversion history?')) return;
    try {
      await apiRequest('/api/history', 'DELETE');
      dispatch({ type: 'SET_HISTORY', payload: [] });
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      {/* Panel */}
      <div className="relative w-full max-w-sm bg-slate-900 border-l border-slate-800 shadow-2xl flex flex-col h-full overflow-hidden animate-slide-in">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800/80">
          <div className="flex items-center gap-2">
            <FiClock className="text-indigo-400" size={18} />
            <h2 className="font-bold text-white text-sm">Conversion History</h2>
            {state.history.length > 0 && (
              <span className="bg-indigo-600/30 text-indigo-400 text-xs font-semibold px-2 py-0.5 rounded-full border border-indigo-500/20">
                {state.history.length}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {state.history.length > 0 && (
              <button onClick={handleClear} className="btn-ghost text-xs text-red-400 hover:text-red-300 py-1 px-2">
                <FiTrash2 size={12} /> Clear
              </button>
            )}
            <button onClick={onClose} className="btn-ghost p-1.5">
              <FiX size={16} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto py-3 px-3 space-y-2">
          {loading && (
            <div className="text-center py-16 text-slate-400 text-sm">
              <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
              Loading history…
            </div>
          )}

          {error && (
            <div className="text-red-400 text-xs text-center py-4">{error}</div>
          )}

          {!loading && !error && state.history.length === 0 && (
            <div className="text-center py-16 text-slate-500 text-sm">
              <FiClock size={32} className="mx-auto mb-3 opacity-30" />
              <p className="font-medium">No conversions yet</p>
              <p className="text-xs mt-1 text-slate-600">Your conversions will appear here</p>
            </div>
          )}

          {state.history.map((item) => (
            <div
              key={item.id || item.conversionId}
              className="card p-3 hover:border-slate-700/80 transition-all group cursor-pointer"
              onClick={() => handleLoad(item)}
            >
              <div className="flex items-center gap-2 mb-2">
                <LangChip lang={item.sourceLang} />
                <MdSwapHoriz className="text-slate-500" size={14} />
                <LangChip lang={item.targetLang} />
                <span className="ml-auto text-xs text-slate-600 group-hover:text-slate-500">
                  {formatDate(item.createdAt)}
                </span>
              </div>
              <div className="font-mono text-xs text-slate-400 bg-slate-800/60 rounded-md p-2 leading-relaxed max-h-12 overflow-hidden">
                {item.sourceCode?.split('\n')[0] || '(empty)'}
              </div>
              <button className="btn-ghost text-xs mt-2 py-1 w-full opacity-0 group-hover:opacity-100 transition-opacity text-indigo-400 justify-center">
                <FiRotateCcw size={12} /> Load into Editor
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function LangChip({ lang }) {
  if (lang === 'java') return <span className="lang-badge-java flex items-center gap-1"><span className="text-orange-400 font-bold text-xs">☕</span> Java</span>;
  return <span className="lang-badge-python flex items-center gap-1"><SiPython size={10} /> Python</span>;
}
