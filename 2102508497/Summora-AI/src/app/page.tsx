'use client';

import * as React from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  Sparkles,
  ArrowRight,
  UploadCloud,
  History,
  CheckCircle2,
  FileCheck,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/brand/Logo';
import { Footer } from '@/components/layout/Footer';

export default function HomePage() {
  const scrollToFeatures = (e: React.MouseEvent) => {
    e.preventDefault();
    const element = document.getElementById('features');
    if (element) {
      element.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="w-full flex flex-col min-h-screen">
      {/* 1. HERO SECTION */}
      <section className="relative overflow-hidden pt-12 pb-20 md:pt-20 md:pb-28">
        {/* Ambient Gradient Glows */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[350px] bg-gradient-to-tr from-purple-600/20 via-indigo-500/20 to-purple-400/10 blur-[120px] rounded-full pointer-events-none -z-10" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
            {/* Left Content */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="lg:col-span-7 space-y-6 text-center lg:text-left"
            >
              {/* Badge */}
              <div className="inline-flex items-center space-x-2 rounded-full border border-purple-500/30 bg-purple-500/10 px-3.5 py-1.5 text-xs font-bold text-purple-700 dark:text-purple-300 shadow-xs">
                <Sparkles className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400" />
                <span>Next-Gen Document Intelligence</span>
              </div>

              {/* Headline */}
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight text-foreground leading-[1.12]">
                Turn Your Documents Into{' '}
                <span className="bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-500 bg-clip-text text-transparent">
                  Knowledge.
                </span>
              </h1>

              {/* Description */}
              <p className="text-base sm:text-lg text-muted-foreground max-w-2xl mx-auto lg:mx-0 leading-relaxed font-normal">
                Your intelligent AI-powered workspace for summarizing documents, understanding complex
                topics, and creating useful study notes in seconds.
              </p>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3.5 pt-2">
                <Link href="/dashboard" prefetch={true} className="w-full sm:w-auto">
                  <Button
                    size="lg"
                    className="w-full sm:w-auto h-12 px-7 rounded-xl font-bold text-sm shadow-xl shadow-purple-500/25 bg-gradient-to-r from-purple-600 via-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white space-x-2 active:scale-[0.99] transition-all"
                  >
                    <span>Get Started</span>
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>

                <button
                  type="button"
                  onClick={scrollToFeatures}
                  className="w-full sm:w-auto inline-flex items-center justify-center h-12 px-7 rounded-xl font-bold text-sm border border-border/80 bg-card/60 hover:bg-muted text-foreground transition-all cursor-pointer"
                >
                  <span>Explore Features</span>
                </button>
              </div>

              {/* Highlights Micro-list */}
              <div className="pt-4 flex flex-wrap items-center justify-center lg:justify-start gap-y-2 gap-x-6 text-xs text-muted-foreground font-medium">
                <span className="flex items-center space-x-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400" />
                  <span>PDF, DOCX &amp; TXT Supported</span>
                </span>
                <span className="flex items-center space-x-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400" />
                  <span>Map-Reduce Document Processing</span>
                </span>
                <span className="flex items-center space-x-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400" />
                  <span>Instant Local Storage History</span>
                </span>
              </div>
            </motion.div>

            {/* Right Visual Representation */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.6, delay: 0.15 }}
              className="lg:col-span-5 relative"
            >
              {/* Decorative Glow */}
              <div className="absolute inset-0 bg-gradient-to-r from-purple-500/20 to-indigo-500/20 rounded-3xl blur-2xl -z-10" />

              {/* Glass Showcase Card */}
              <div className="rounded-3xl border border-border/80 bg-card/90 p-5 sm:p-6 shadow-2xl backdrop-blur-xl space-y-4">
                {/* Header Window Bar */}
                <div className="flex items-center justify-between border-b border-border/60 pb-3">
                  <div className="flex items-center space-x-2">
                    <div className="h-3 w-3 rounded-full bg-red-400/80" />
                    <div className="h-3 w-3 rounded-full bg-amber-400/80" />
                    <div className="h-3 w-3 rounded-full bg-emerald-400/80" />
                    <span className="ml-2 text-xs font-semibold text-muted-foreground">
                      Document Synthesis
                    </span>
                  </div>
                  <span className="rounded-full bg-purple-500/10 px-2 py-0.5 text-[10px] font-bold text-purple-700 dark:text-purple-300">
                    Live Stream
                  </span>
                </div>

                {/* Input Document Preview */}
                <div className="rounded-2xl border border-border/80 bg-muted/30 p-3.5 flex items-center space-x-3.5">
                  <div className="h-10 w-10 rounded-xl bg-purple-500/10 flex items-center justify-center text-purple-600 dark:text-purple-400 shrink-0">
                    <FileCheck className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-foreground truncate">
                      Research_Paper_Quantum_Computing.pdf
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      4,820 words • 18 pages • Academic Analysis
                    </p>
                  </div>
                  <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full shrink-0">
                    Processed
                  </span>
                </div>

                {/* Processing Indicator */}
                <div className="flex items-center justify-center py-1">
                  <div className="flex items-center space-x-2 px-3 py-1 rounded-full bg-purple-500/10 border border-purple-500/20 text-[11px] font-semibold text-purple-700 dark:text-purple-300">
                    <Zap className="h-3.5 w-3.5 animate-pulse" />
                    <span>Intelligent Synthesis Engine</span>
                  </div>
                </div>

                {/* Synthesis Output Preview */}
                <div className="rounded-2xl border border-purple-500/30 bg-purple-500/5 p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-foreground flex items-center space-x-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400" />
                      <span>Executive Synthesis</span>
                    </span>
                    <span className="text-[10px] font-bold text-purple-600 dark:text-purple-400">
                      84% Reduction
                    </span>
                  </div>

                  <p className="text-xs text-foreground/90 leading-relaxed">
                    The paper proposes a novel error-mitigation topology reducing qubit decoherence
                    overhead by <strong>3.4x</strong> across multi-stage quantum algorithms.
                  </p>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-card border border-border/80 text-muted-foreground">
                      💡 Core Premise
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-card border border-border/80 text-muted-foreground">
                      🎯 Key Findings
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-card border border-border/80 text-muted-foreground">
                      ⏱ 2 min read
                    </span>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 2. FEATURES SECTION */}
      <section id="features" className="py-20 border-t border-border/80 bg-muted/20 scroll-mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          {/* Section Header */}
          <div className="text-center max-w-3xl mx-auto space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-widest text-purple-600 dark:text-purple-400">
              Comprehensive Capabilities
            </h2>
            <h3 className="text-3xl sm:text-4xl font-black tracking-tight text-foreground">
              Everything You Need to Master Documents
            </h3>
            <p className="text-sm sm:text-base text-muted-foreground">
              Powerful AI-driven tools built to transform dense academic papers, legal documents, and
              notes into structured, high-retention knowledge.
            </p>
          </div>

          {/* Feature Cards Grid (3 Core Features) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
            {/* Feature 1: Smart Summarization */}
            <div className="group rounded-3xl border border-border/80 bg-card p-6 shadow-xs hover:shadow-xl hover:border-purple-400/50 dark:hover:border-purple-600/50 transition-all duration-300">
              <div className="h-12 w-12 rounded-2xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <Sparkles className="h-6 w-6" />
              </div>
              <h4 className="text-base font-bold text-foreground mb-1.5">
                1. Smart Summarization
              </h4>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Generate brief, detailed, bullet-point, and key-takeaway summaries tailored to your exact
                learning or research preferences.
              </p>
            </div>

            {/* Feature 2: Document Upload */}
            <div className="group rounded-3xl border border-border/80 bg-card p-6 shadow-xs hover:shadow-xl hover:border-purple-400/50 dark:hover:border-purple-600/50 transition-all duration-300">
              <div className="h-12 w-12 rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <UploadCloud className="h-6 w-6" />
              </div>
              <h4 className="text-base font-bold text-foreground mb-1.5">
                2. Document Upload
              </h4>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Upload and process PDF, DOCX, and TXT documents effortlessly with drag-and-drop validation
                and high-fidelity text extraction.
              </p>
            </div>

            {/* Feature 3: Summary History */}
            <div className="group rounded-3xl border border-border/80 bg-card p-6 shadow-xs hover:shadow-xl hover:border-purple-400/50 dark:hover:border-purple-600/50 transition-all duration-300">
              <div className="h-12 w-12 rounded-2xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <History className="h-6 w-6" />
              </div>
              <h4 className="text-base font-bold text-foreground mb-1.5">
                3. Summary History
              </h4>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Access previously generated summaries in your local browser history with instant reload,
                search, and individual deletion controls.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. HOW IT WORKS SECTION */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          {/* Section Header */}
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-widest text-purple-600 dark:text-purple-400">
              Simple Three-Step Workflow
            </h2>
            <h3 className="text-3xl sm:text-4xl font-black tracking-tight text-foreground">
              How Summora AI Works
            </h3>
            <p className="text-sm text-muted-foreground">
              Turn hundreds of pages into crisp takeaways in three effortless steps.
            </p>
          </div>

          {/* Three Steps Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 relative">
            {/* Step 1 */}
            <div className="rounded-3xl border border-border/80 bg-card p-7 shadow-xs space-y-4 text-center sm:text-left relative">
              <div className="h-12 w-12 rounded-2xl bg-purple-600 text-white font-black text-lg flex items-center justify-center shadow-lg shadow-purple-600/20">
                1
              </div>
              <h4 className="text-base font-bold text-foreground">
                Upload or paste your document
              </h4>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Drag-and-drop a PDF, Word document (.docx), or plain text file. You can also paste raw
                articles directly into the text editor.
              </p>
            </div>

            {/* Step 2 */}
            <div className="rounded-3xl border border-border/80 bg-card p-7 shadow-xs space-y-4 text-center sm:text-left relative">
              <div className="h-12 w-12 rounded-2xl bg-indigo-600 text-white font-black text-lg flex items-center justify-center shadow-lg shadow-indigo-600/20">
                2
              </div>
              <h4 className="text-base font-bold text-foreground">
                Select your preferred summary style
              </h4>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Choose from Brief, Detailed, Bullet points, Key Takeaways, Action Items, or ELI5 formats.
                Adjust the target length and output language.
              </p>
            </div>

            {/* Step 3 */}
            <div className="rounded-3xl border border-border/80 bg-card p-7 shadow-xs space-y-4 text-center sm:text-left relative">
              <div className="h-12 w-12 rounded-2xl bg-purple-700 text-white font-black text-lg flex items-center justify-center shadow-lg shadow-purple-700/20">
                3
              </div>
              <h4 className="text-base font-bold text-foreground">
                Generate, understand, and save your summary
              </h4>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Watch the summary stream live. Copy the result, download as Markdown or plain text, and
                revisit saved summaries in your local history anytime.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4. CALL-TO-ACTION (CTA) SECTION */}
      <section className="py-16">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-gradient-to-r from-purple-700 via-purple-600 to-indigo-600 p-8 sm:p-12 text-white text-center shadow-2xl shadow-purple-600/20 space-y-6 relative overflow-hidden">
            {/* Background elements */}
            <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-white/10 rounded-full blur-2xl pointer-events-none" />
            <div className="absolute bottom-0 left-0 -ml-16 -mb-16 w-64 h-64 bg-indigo-400/20 rounded-full blur-2xl pointer-events-none" />

            <div className="relative z-10 max-w-2xl mx-auto space-y-3">
              <h3 className="text-3xl sm:text-4xl font-black tracking-tight">
                Start Learning Smarter Today.
              </h3>
              <p className="text-sm sm:text-base text-purple-100 leading-relaxed font-normal">
                Transform lengthy documents into clear and useful knowledge.
              </p>
              <div className="pt-3">
                <Link href="/dashboard/summarizer" prefetch={true}>
                  <Button
                    size="lg"
                    className="h-12 px-8 rounded-xl font-bold text-sm bg-white text-purple-900 hover:bg-purple-50 shadow-xl active:scale-[0.99] transition-all"
                  >
                    <Sparkles className="h-4 w-4 text-purple-700 mr-2" />
                    <span>Start Summarizing</span>
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. FOOTER */}
      <Footer />
    </div>
  );
}
