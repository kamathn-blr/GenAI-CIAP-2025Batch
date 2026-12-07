import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  Cpu,
  Menu,
  Moon,
  Sun,
  X,
  Calculator,
  History,
  BookOpen,
  Layers,
  Home,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext.jsx';
import { api } from '../services/api.js';

const navLinks = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/estimator', label: 'Estimator', icon: Calculator },
  { to: '/history', label: 'History', icon: History },
  { to: '/catalogue', label: 'Catalogue', icon: Layers },
  { to: '/api-docs', label: 'API Docs', icon: BookOpen },
];

export default function Navbar() {
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [health, setHealth] = useState(null);

  useEffect(() => {
    api
      .checkHealth()
      .then((res) => setHealth(res))
      .catch(() => setHealth({ status: 'offline' }));
  }, []);

  const isHealthy = health?.status === 'healthy';
  const geminiReady = health?.checks?.geminiConfigured;

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200/80 bg-white/80 backdrop-blur-md dark:border-zinc-800/80 dark:bg-zinc-950/80">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm">
            <Cpu className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <span className="text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
              EstiMate
            </span>
            <span className="ml-1 rounded-md bg-indigo-50 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
              AI
            </span>
            <p className="hidden text-[11px] text-zinc-500 sm:block dark:text-zinc-400">
              Engineering Cost Estimator
            </p>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-1 md:flex">
          {navLinks.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                    : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100'
                }`
              }
            >
              <Icon className="h-4 w-4" />
              {label}
            </NavLink>
          ))}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2.5">
          <div
            title={
              isHealthy
                ? geminiReady
                  ? 'Backend online & Gemini AI configured'
                  : 'Backend online — set GEMINI_API_KEY in backend/.env'
                : 'Backend server unreachable'
            }
            className="hidden items-center gap-2 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 text-xs font-medium text-zinc-600 sm:flex dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                !health
                  ? 'bg-zinc-400'
                  : isHealthy && geminiReady
                    ? 'bg-emerald-500'
                    : isHealthy
                      ? 'bg-amber-500'
                      : 'bg-rose-500'
              }`}
            />
            <span>
              {!health
                ? 'Checking API...'
                : isHealthy && geminiReady
                  ? 'Gemini Ready'
                  : isHealthy
                    ? 'API Online (No Key)'
                    : 'API Offline'}
            </span>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle menu"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 md:hidden dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-zinc-200 bg-white px-4 py-3 md:hidden dark:border-zinc-800 dark:bg-zinc-950">
          <div className="flex flex-col gap-1">
            {navLinks.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium ${
                    isActive
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                      : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}
