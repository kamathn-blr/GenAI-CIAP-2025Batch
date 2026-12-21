import React, { useState, useEffect } from 'react';
import { FiX, FiKey, FiCheck, FiAlertCircle, FiExternalLink, FiCpu, FiDatabase } from 'react-icons/fi';
import { useApp } from '../context/AppContext';

export default function SettingsModal({ onClose }) {
  const { apiRequest } = useApp();
  const [geminiKey, setGeminiKey] = useState(() => localStorage.getItem('gemini_api_key') || '');
  const [saved, setSaved] = useState(false);
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest('/api/health')
      .then((data) => {
        setHealth(data.health);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [apiRequest]);

  const handleSave = () => {
    const trimmed = geminiKey.trim();
    if (trimmed) {
      localStorage.setItem('gemini_api_key', trimmed);
    } else {
      localStorage.removeItem('gemini_api_key');
    }
    setSaved(true);
    setTimeout(() => {
      setSaved(false);
      onClose();
    }, 1200);
  };

  const handleClear = () => {
    localStorage.removeItem('gemini_api_key');
    setGeminiKey('');
  };

  const isServerConfigured = health?.services?.gemini?.configured;
  const hasBrowserKey = Boolean(geminiKey.trim());
  const isReady = isServerConfigured || hasBrowserKey;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <FiKey className="text-indigo-400" size={18} />
            <h2 className="text-white font-bold text-base">AI Configuration & Settings</h2>
          </div>
          <button onClick={onClose} className="btn-ghost p-1.5">
            <FiX size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {/* Status Badge */}
          <div className="card p-3.5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${isReady ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/20' : 'bg-amber-500/15 text-amber-400 border border-amber-500/20'}`}>
                <FiCpu size={18} />
              </div>
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Gemini AI Status</div>
                <div className="text-sm font-bold text-white flex items-center gap-1.5 mt-0.5">
                  <span className={`w-2 h-2 rounded-full ${isReady ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'}`}></span>
                  {isReady ? 'Ready for Conversions' : 'Key Required'}
                </div>
              </div>
            </div>
            {health && (
              <span className="text-xs text-slate-400 font-mono bg-slate-800 px-2 py-1 rounded">
                {health.services.gemini.model}
              </span>
            )}
          </div>

          {/* Key Input */}
          <div>
            <label className="block text-slate-300 text-xs font-semibold mb-2 flex items-center justify-between">
              <span>Google Gemini API Key</span>
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noreferrer"
                className="text-indigo-400 hover:text-indigo-300 text-xs flex items-center gap-1"
              >
                Get Free Key <FiExternalLink size={11} />
              </a>
            </label>
            <input
              type="password"
              value={geminiKey}
              onChange={(e) => setGeminiKey(e.target.value)}
              placeholder="Paste AIzaSy... key here"
              className="w-full bg-slate-800/80 border border-slate-700/80 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <p className="text-xs text-slate-400 mt-2">
              Keys can also be configured permanently in the server <code className="bg-slate-800 px-1 rounded text-indigo-300">.env</code> file.
            </p>
          </div>

          {/* Database & System Info */}
          {health && (
            <div className="border-t border-slate-800/80 pt-4 grid grid-cols-2 gap-3 text-xs">
              <div className="card p-3">
                <div className="text-slate-500 font-semibold uppercase mb-1">Storage Mode</div>
                <div className="text-slate-200 font-mono flex items-center gap-1">
                  <FiDatabase size={12} className="text-indigo-400" />
                  {health.services.database.storageType}
                </div>
              </div>
              <div className="card p-3">
                <div className="text-slate-500 font-semibold uppercase mb-1">Server Runtime</div>
                <div className="text-slate-200 font-mono">
                  Node {health.services.server.nodeVersion}
                </div>
              </div>
            </div>
          )}

          {/* Success banner */}
          {saved && (
            <div className="alert-success">
              <FiCheck size={16} />
              <span>API Key saved successfully!</span>
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-between pt-2">
            <button
              onClick={handleClear}
              className="btn-ghost text-xs text-slate-400 hover:text-red-400"
            >
              Clear Key
            </button>
            <div className="flex items-center gap-2">
              <button onClick={onClose} className="btn-secondary text-xs px-3 py-2">
                Cancel
              </button>
              <button onClick={handleSave} className="btn-primary text-xs px-4 py-2">
                <FiCheck size={14} /> Save Configuration
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
