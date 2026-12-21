'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

/**
 * Shared layout shell for public documentation, legal, pricing, and status pages.
 * Syncs persisted theme/accent attributes directly to <html> without effect setState.
 */
export default function StaticPageShell({
  children,
  maxWidthClass = 'max-w-3xl',
}) {
  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem('jforge_theme');
      if (savedTheme === 'light' || savedTheme === 'dark') {
        document.documentElement.setAttribute('data-theme', savedTheme);
      }
      const savedAccent = localStorage.getItem('jforge_accent');
      if (savedAccent && ['orange', 'violet', 'emerald', 'sky', 'rose'].includes(savedAccent)) {
        document.documentElement.setAttribute('data-accent', savedAccent);
      }
    } catch {
      // Ignore storage access failures
    }
  }, []);

  return (
    <div
      className="min-h-screen py-12 px-4 sm:px-8"
      style={{ backgroundColor: 'var(--bg-app)', color: 'var(--text-main)' }}
    >
      <div className={`${maxWidthClass} mx-auto space-y-8`}>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-mono hover:underline"
          style={{ color: 'var(--text-secondary)' }}
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to J-Forge
        </Link>
        {children}
      </div>
    </div>
  );
}
