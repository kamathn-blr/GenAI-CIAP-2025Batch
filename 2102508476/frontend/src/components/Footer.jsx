import { Link } from 'react-router-dom';
import { Cpu } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="border-t border-zinc-200 bg-white py-10 dark:border-zinc-800 dark:bg-zinc-950">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <Cpu className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Engineering Project Cost & Component Estimator
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Powered by Google Gemini AI + Deterministic Backend INR Cost Engine
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
          <Link to="/estimator" className="hover:text-zinc-900 dark:hover:text-zinc-100">
            Estimator
          </Link>
          <Link to="/history" className="hover:text-zinc-900 dark:hover:text-zinc-100">
            Saved Projects
          </Link>
          <Link to="/catalogue" className="hover:text-zinc-900 dark:hover:text-zinc-100">
            INR Catalogue
          </Link>
          <Link to="/api-docs" className="hover:text-zinc-900 dark:hover:text-zinc-100">
            REST API & Webhooks
          </Link>
        </div>
      </div>
    </footer>
  );
}
