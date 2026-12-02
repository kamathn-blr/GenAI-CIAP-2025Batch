import React, { useState } from 'react';
import { FiCode, FiMenu, FiX, FiBook, FiZap, FiKey } from 'react-icons/fi';
import { MdSwapHoriz } from 'react-icons/md';
import { useTheme } from '../context/ThemeContext';
import SettingsModal from './SettingsModal';

export default function Navbar({ page, setPage }) {
  const { theme, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const navLinks = [
    { id: 'home', label: 'Home', icon: null },
    { id: 'converter', label: 'Converter', icon: <FiZap size={15} /> },
    { id: 'docs', label: 'API Docs', icon: <FiBook size={15} /> },
  ];

  return (
    <>
      <nav className="sticky top-0 z-50 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            {/* Logo */}
            <button
              onClick={() => setPage('home')}
              className="flex items-center gap-2.5 group"
            >
              <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/30 group-hover:scale-105 transition-transform">
                <MdSwapHoriz className="text-white" size={22} />
              </div>
              <div className="leading-tight">
                <span className="text-sm font-bold text-white tracking-tight block">AI Code</span>
                <span className="text-xs text-indigo-400 font-semibold tracking-wider uppercase block">Converter</span>
              </div>
            </button>

            {/* Desktop Navigation */}
            <div className="hidden md:flex items-center gap-1">
              {navLinks.map((link) => (
                <button
                  key={link.id}
                  onClick={() => setPage(link.id)}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                    page === link.id
                      ? 'bg-indigo-600/20 text-indigo-400'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                  }`}
                >
                  {link.icon}
                  {link.label}
                </button>
              ))}
            </div>

            {/* Right side: AI Settings + Theme Toggle + CTA */}
            <div className="hidden md:flex items-center gap-2">
              <button
                onClick={() => setShowSettings(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700/50 transition-all"
                title="Configure Gemini API Key"
              >
                <FiKey size={13} className="text-indigo-400" />
                <span>AI Key</span>
              </button>
              <button
                onClick={toggleTheme}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 transition-all"
                title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              >
                {theme === 'dark' ? '☀️' : '🌙'}
              </button>
              <button
                onClick={() => setPage('converter')}
                className="btn-primary text-xs px-3 py-2"
              >
                <FiCode size={14} />
                Start Converting
              </button>
            </div>

            {/* Mobile menu button */}
            <button
              className="md:hidden p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
              onClick={() => setMenuOpen((o) => !o)}
            >
              {menuOpen ? <FiX size={20} /> : <FiMenu size={20} />}
            </button>
          </div>

          {/* Mobile Menu */}
          {menuOpen && (
            <div className="md:hidden border-t border-slate-800/80 py-3 space-y-1 pb-4">
              {navLinks.map((link) => (
                <button
                  key={link.id}
                  onClick={() => { setPage(link.id); setMenuOpen(false); }}
                  className={`flex items-center gap-2 w-full px-4 py-2.5 rounded-lg text-sm font-medium transition-all ${
                    page === link.id
                      ? 'bg-indigo-600/20 text-indigo-400'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                  }`}
                >
                  {link.icon}
                  {link.label}
                </button>
              ))}
              <div className="flex items-center gap-2 px-4 pt-2">
                <button
                  onClick={() => { setShowSettings(true); setMenuOpen(false); }}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs text-slate-300 bg-slate-800/80 border border-slate-700/50 flex-1 justify-center"
                >
                  <FiKey size={13} className="text-indigo-400" /> AI Key
                </button>
                <button
                  onClick={toggleTheme}
                  className="p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
                >
                  {theme === 'dark' ? '☀️' : '🌙'}
                </button>
              </div>
            </div>
          )}
        </div>
      </nav>

      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}
    </>
  );
}
