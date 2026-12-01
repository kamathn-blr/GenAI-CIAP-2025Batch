'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Sparkles,
  BookOpen,
  Clock,
  ArrowRight,
  Trash2,
  FileText,
  Plus,
  Flame,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/toast';
import { SavedSummary } from '@/types';
import { getRecentSummaries, deleteSummary } from '@/lib/storage';

export default function DashboardOverviewPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [summaries, setSummaries] = React.useState<SavedSummary[]>([]);
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setSummaries(getRecentSummaries());
    setMounted(true);
  }, []);

  const totalSummaries = summaries.length;
  const totalWords = summaries.reduce((acc, curr) => acc + (curr.inputWordCount || 0), 0);
  const lastUsedFormatted = React.useMemo(() => {
    if (summaries.length === 0) return 'No activity yet';
    const date = new Date(summaries[0].createdAt);
    return date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }, [summaries]);

  const handleDelete = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    const updated = deleteSummary(id);
    setSummaries(updated);
    toast('Summary deleted from local history', 'info');
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-8"
    >
      {/* 1. Cleaner Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-purple-700 via-purple-600 to-indigo-600 p-6 md:p-8 text-white shadow-xl shadow-purple-500/15">
        <div className="relative z-10 max-w-2xl space-y-3">
          <div className="inline-flex items-center space-x-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-bold tracking-wider uppercase backdrop-blur-md">
            <Flame className="h-3.5 w-3.5 text-amber-300" />
            <span>Intelligent AI Document Synthesis</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
            Turn Lengthy Documents Into Instant Knowledge
          </h1>

          <p className="text-xs sm:text-sm text-purple-100 leading-relaxed font-normal">
            Synthesize research papers, articles, and textbooks in real time with ultra-fast AI inference and intelligent map-reduce chunking.
          </p>

          <div className="pt-2">
            <Link href="/dashboard/summarizer" prefetch={true}>
              <Button
                size="sm"
                className="bg-white text-purple-900 hover:bg-purple-50 shadow-lg font-bold text-xs space-x-1.5 h-10 px-5"
              >
                <Sparkles className="h-4 w-4 text-purple-700" />
                <span>Create New Summary</span>
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* 2. Real Statistics Cards (from localStorage) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Card 1: Total Summaries */}
        <Card className="p-5 space-y-2 hover:border-purple-300 dark:hover:border-purple-800 transition-colors shadow-xs">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-bold uppercase tracking-wider text-[10px]">Total Summaries</span>
            <div className="h-8 w-8 rounded-xl bg-purple-100 dark:bg-purple-950/70 flex items-center justify-center text-purple-600 dark:text-purple-400">
              <Sparkles className="h-4 w-4" />
            </div>
          </div>
          <div className="text-3xl font-black text-foreground">
            {mounted ? totalSummaries : '...'}
          </div>
          <p className="text-[11px] text-muted-foreground font-medium">
            Stored securely in local storage (last 10)
          </p>
        </Card>

        {/* Card 2: Words Processed */}
        <Card className="p-5 space-y-2 hover:border-purple-300 dark:hover:border-purple-800 transition-colors shadow-xs">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-bold uppercase tracking-wider text-[10px]">Words Processed</span>
            <div className="h-8 w-8 rounded-xl bg-indigo-100 dark:bg-indigo-950/70 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
              <BookOpen className="h-4 w-4" />
            </div>
          </div>
          <div className="text-3xl font-black text-foreground">
            {mounted ? totalWords.toLocaleString() : '...'}
          </div>
          <p className="text-[11px] text-muted-foreground font-medium">
            Total source words processed
          </p>
        </Card>

        {/* Card 3: Last Used */}
        <Card className="p-5 space-y-2 hover:border-purple-300 dark:hover:border-purple-800 transition-colors shadow-xs">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-bold uppercase tracking-wider text-[10px]">Last Used</span>
            <div className="h-8 w-8 rounded-xl bg-purple-100 dark:bg-purple-950/70 flex items-center justify-center text-purple-600 dark:text-purple-400">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-black text-foreground truncate">
            {mounted ? lastUsedFormatted : '...'}
          </div>
          <p className="text-[11px] text-muted-foreground font-medium">
            Latest session timestamp
          </p>
        </Card>
      </div>

      {/* 3. Recent Summaries List with Click-to-Open and Delete */}
      <Card className="overflow-hidden shadow-xs border border-border/80">
        <CardHeader className="flex flex-row items-center justify-between p-5 border-b border-border/80 bg-card/60">
          <div>
            <CardTitle className="text-base font-bold text-foreground">Recent Summaries</CardTitle>
            <CardDescription className="text-xs">
              Click any item to view in the summarizer workspace
            </CardDescription>
          </div>
          <Link href="/dashboard/summarizer" prefetch={true}>
            <Button
              size="sm"
              className="h-8 space-x-1.5 text-xs font-semibold bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Summary</span>
            </Button>
          </Link>
        </CardHeader>
        <CardContent className="p-0">
          {!mounted || summaries.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <div className="h-12 w-12 rounded-2xl bg-muted/60 flex items-center justify-center text-muted-foreground mx-auto">
                <FileText className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">No summaries saved yet</p>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                  Start by pasting text or uploading a PDF, DOCX, or TXT file in the AI Summarizer.
                </p>
              </div>
              <Link href="/dashboard/summarizer" prefetch={true}>
                <Button variant="outline" size="sm" className="text-xs font-semibold mt-2">
                  Launch Summarizer
                </Button>
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {summaries.map((item) => (
                <div
                  key={item.id}
                  onClick={() => router.push(`/dashboard/summarizer?id=${item.id}`)}
                  className="p-4 flex items-center justify-between hover:bg-muted/40 cursor-pointer transition-colors group"
                >
                  <div className="flex items-center space-x-3.5 overflow-hidden pr-3">
                    <div className="h-10 w-10 rounded-xl bg-purple-100 dark:bg-purple-950/60 flex items-center justify-center text-purple-600 dark:text-purple-400 shrink-0 group-hover:scale-105 transition-transform">
                      <Sparkles className="h-5 w-5" />
                    </div>
                    <div className="overflow-hidden">
                      <div className="flex items-center space-x-2">
                        <p className="font-bold text-xs sm:text-sm text-foreground truncate">
                          {item.title}
                        </p>
                        <Badge variant="outline" className="text-[9px] uppercase font-bold shrink-0">
                          {item.summaryType}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {item.outputWordCount.toLocaleString()} words •{' '}
                        {new Date(item.createdAt).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                        })}
                        {item.fileName ? ` • ${item.fileName}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => handleDelete(e, item.id)}
                      className="p-2 rounded-lg text-muted-foreground hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                      title="Delete from history"
                      aria-label="Delete summary"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                    <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-foreground group-hover:translate-x-0.5 transition-all" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}
