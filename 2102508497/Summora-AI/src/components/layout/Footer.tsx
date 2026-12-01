'use client';

import * as React from 'react';
import Link from 'next/link';
import { Sparkles, FileText, CheckCircle2, ShieldCheck, ArrowUpRight } from 'lucide-react';
import { Logo } from '@/components/brand/Logo';

export function Footer() {
  const scrollToFeatures = (e: React.MouseEvent) => {
    e.preventDefault();
    const element = document.getElementById('features');
    if (element) {
      element.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <footer className="border-t border-border/80 bg-card/60 backdrop-blur-md pt-16 pb-12 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        {/* Main Footer Multi-Column Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 lg:gap-8">
          {/* Column 1: Brand Info (Span 2) */}
          <div className="lg:col-span-2 space-y-4">
            <Logo href="/" size="md" />
            <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed max-w-sm">
              Summora AI is an intelligent workspace engineered to transform dense research papers,
              legal files, and academic documents into structured, high-retention knowledge in seconds.
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-purple-500/10 border border-purple-500/20 text-purple-700 dark:text-purple-300 font-semibold text-[11px]">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Private &amp; Secure</span>
              </span>
              <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-semibold text-[11px]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Local History</span>
              </span>
            </div>
          </div>

          {/* Column 2: Platform Navigation */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-foreground uppercase tracking-wider">
              Navigation
            </h4>
            <ul className="space-y-2 text-xs text-muted-foreground font-medium">
              <li>
                <Link href="/" className="hover:text-foreground transition-colors">
                  Home
                </Link>
              </li>
              <li>
                <a
                  href="#features"
                  onClick={scrollToFeatures}
                  className="hover:text-foreground transition-colors cursor-pointer"
                >
                  Explore Features
                </a>
              </li>
              <li>
                <Link href="/dashboard" prefetch={true} className="hover:text-foreground transition-colors">
                  Overview Dashboard
                </Link>
              </li>
              <li>
                <Link
                  href="/dashboard/summarizer"
                  prefetch={true}
                  className="hover:text-foreground transition-colors flex items-center space-x-1"
                >
                  <span>AI Summarizer</span>
                  <ArrowUpRight className="h-3 w-3" />
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Document Formats */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-foreground uppercase tracking-wider">
              Supported Formats
            </h4>
            <ul className="space-y-2 text-xs text-muted-foreground font-medium">
              <li className="flex items-center space-x-1.5">
                <FileText className="h-3 w-3 text-purple-600 dark:text-purple-400" />
                <span>PDF Documents (.pdf)</span>
              </li>
              <li className="flex items-center space-x-1.5">
                <FileText className="h-3 w-3 text-indigo-600 dark:text-indigo-400" />
                <span>Word Files (.docx)</span>
              </li>
              <li className="flex items-center space-x-1.5">
                <FileText className="h-3 w-3 text-purple-600 dark:text-purple-400" />
                <span>Plain Text Files (.txt)</span>
              </li>
              <li className="flex items-center space-x-1.5">
                <FileText className="h-3 w-3 text-indigo-600 dark:text-indigo-400" />
                <span>Direct Text Pasting</span>
              </li>
            </ul>
          </div>

          {/* Column 4: Summary Styles */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-foreground uppercase tracking-wider">
              Summary Styles
            </h4>
            <ul className="space-y-2 text-xs text-muted-foreground font-medium">
              <li>Brief Executive Synthesis</li>
              <li>Comprehensive Deep Dive</li>
              <li>Key Takeaways &amp; Bullets</li>
              <li>Actionable Checklists</li>
              <li>ELI5 (Simple Analogies)</li>
            </ul>
          </div>
        </div>

        {/* Bottom Sub-Footer Bar */}
        <div className="border-t border-border/70 pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
          <p>
            &copy; {new Date().getFullYear()} Summora AI. All rights reserved.
          </p>

          <p className="flex items-center space-x-1.5">
            <Sparkles className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400" />
            <span>Turn Documents Into Knowledge.</span>
          </p>
        </div>
      </div>
    </footer>
  );
}
