"use client";

import * as React from 'react';
import { AlertTriangle } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { Sparkles, Loader2, Trash2, History } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SummaryOptions } from '@/components/summarizer/SummaryOptions';
import { SummaryPanel } from '@/components/summarizer/SummaryPanel';
import { FileUploadDropzone } from '@/components/summarizer/FileUploadDropzone';
import { useToast } from '@/components/ui/toast';
import { extractText } from '@/lib/extractor';
import { DEFAULT_MODEL } from '@/config/models';
import { SummaryConfig, SavedSummary } from '@/types';
import { getRecentSummaries, saveSummary, deleteSummary } from '@/lib/storage';

export default function SummarizerPage() {
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const summaryIdParam = searchParams?.get('id');

  const [inputMode, setInputMode] = React.useState<'paste' | 'file'>('paste');
  const [pastedText, setPastedText] = React.useState('');
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);

  const [config, setConfig] = React.useState<SummaryConfig>({
    type: 'detailed',
    length: 'medium',
    language: 'English',
    model: DEFAULT_MODEL,
  });

  const [currentSummary, setCurrentSummary] = React.useState<SavedSummary | null>(null);
  const [recentSummaries, setRecentSummaries] = React.useState<SavedSummary[]>([]);
  const [generationMetrics, setGenerationMetrics] = React.useState<{model:string; elapsed?:number; firstToken?:number; totalWords?:number}>({model: DEFAULT_MODEL});
  const [streamingContent, setStreamingContent] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [isStreaming, setIsStreaming] = React.useState(false);
  const [stage, setStage] = React.useState<string | undefined>(undefined);
  const [errorMsg, setErrorMsg] = React.useState<string | undefined>(undefined);

  // Load recent summaries
  React.useEffect(() => {
    const list = getRecentSummaries();
    setRecentSummaries(list);
    if (summaryIdParam) {
      const match = list.find((s) => s.id === summaryIdParam);
      if (match) setCurrentSummary(match);
    } else if (list.length > 0 && !currentSummary) {
      setCurrentSummary(list[0]);
    }
  }, [summaryIdParam]);

  const inputWords = React.useMemo(() => {
    if (inputMode === 'paste') {
      return pastedText.split(/\s+/).filter(Boolean).length;
    }
    if (selectedFile) {
      return Math.round(selectedFile.size / 6.5);
    }
    return 0;
  }, [inputMode, pastedText, selectedFile]);

  const inputReadingTime = Math.max(1, Math.ceil(inputWords / 200));

  const handleGenerate = async () => {
    if (inputMode === 'paste' && !pastedText.trim()) {
      toast('Please enter or paste text to summarize.', 'error');
      return;
    }
    if (inputMode === 'file' && !selectedFile) {
      toast('Please choose or drop a PDF, DOCX, or TXT file.', 'error');
      return;
    }

    setLoading(true);
    setIsStreaming(true);
    setStreamingContent('');
    setCurrentSummary(null);
    setStage('Preparing summary');
    setErrorMsg(undefined);

    try {
      let res: Response;
      if (inputMode === 'file' && selectedFile) {
          setStage('Extracting document text');
          const extractedText = await extractText(selectedFile);
          const body = {
            text: extractedText,
            type: config.type,
            length: config.length,
            language: config.language,
            model: config.model,
            fileName: selectedFile.name,
          };
          res = await fetch('/api/summarize', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          });
      } else {
        setStage('Extracting document text');
        res = await fetch('/api/summarize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: pastedText.trim(),
            type: config.type,
            length: config.length,
            language: config.language,
            model: config.model,
          }),
        });
      }

      if (!res.ok) {
        // Safely parse error response which might not be JSON
        const contentType = res.headers.get('content-type') || '';
        let errorMsg = 'Summarization failed';
        if (contentType.includes('application/json')) {
          try {
            const err = await res.json();
            errorMsg = err.error || err.message || errorMsg;
          } catch {
            // ignore JSON parse error
          }
        } else {
          try {
            const txt = await res.text();
            errorMsg = txt;
          } catch {
            // ignore text read error
          }
        }
        throw new Error(errorMsg);
      }
      if (!res.body) throw new Error('ReadableStream not supported');

      setStage('Generating AI summary');
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let full = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        full += chunk;
        setStreamingContent(full);
      }
      setIsStreaming(false);
      setStage('Summary completed');

      const title =
        selectedFile?.name.replace(/\.[^/.]+$/, '') ||
        (pastedText.slice(0, 50).trim() + (pastedText.length > 50 ? '...' : '')) ||
        'Document Summary';

      const saved: SavedSummary = {
        id: crypto.randomUUID(),
        title,
        summaryType: config.type,
        length: config.length,
        language: config.language,
        model: config.model,
        content: full,
        inputWordCount: inputWords,
        outputWordCount: full.split(/\s+/).filter(Boolean).length,
        inputReadingTimeMinutes: inputReadingTime,
        outputReadingTimeMinutes: Math.max(1, Math.ceil(full.split(/\s+/).length / 200)),
        sourceType: inputMode === 'file' ? 'file' : 'pasted',
        createdAt: new Date().toISOString(),
        fileName: selectedFile?.name,
      };
      saveSummary(saved);
      setCurrentSummary(saved);
      setRecentSummaries(getRecentSummaries());
      toast('Summary ready', 'success');
    } catch (e: any) {
      setErrorMsg(e.message);
      setStage(undefined);
      toast(e.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteSummary = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    const updated = deleteSummary(id);
    setRecentSummaries(updated);
    if (currentSummary?.id === id) setCurrentSummary(null);
    toast('Summary deleted', 'info');
  };

  return (
    <motion.div className="mx-auto max-w-6xl space-y-6 py-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-foreground">AI Summarizer</h1>
        <p className="text-muted-foreground text-sm">
          Transform lengthy documents into actionable knowledge with intelligent AI summarization.
        </p>
      </div>
      <div className="mx-auto max-w-6xl flex flex-col lg:flex-row gap-6 p-4">
        {/* Left column */}
        <div className="lg:w-2/5 space-y-4">
          {/* Tabs */}
          <div className="flex border-b border-border/30 mb-2">
            <button
              className={`px-4 py-2 ${inputMode === 'paste' ? 'border-b-2 border-primary text-primary' : 'text-muted-foreground'}`}
              onClick={() => setInputMode('paste')}
            >
              Paste Text
            </button>
            <button
              className={`px-4 py-2 ${inputMode === 'file' ? 'border-b-2 border-primary text-primary' : 'text-muted-foreground'}`}
              onClick={() => setInputMode('file')}
            >
              Upload Document
            </button>
          </div>
          {/* Input body */}
          {inputMode === 'paste' ? (
            <div className="space-y-2">
              <textarea
                rows={8}
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder="Paste your research paper, lecture notes, article, or dense document here..."
                className="w-full rounded-xl border border-input bg-card p-3.5 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 shadow-xs resize-none"
              />
              {pastedText.trim().length > 0 && (
                <div className="flex items-center justify-between text-[11px] text-muted-foreground px-1">
                  <span>
                    <strong className="text-foreground">{inputWords.toLocaleString()}</strong> words
                  </span>
                  <span>~{inputReadingTime} min read</span>
                </div>
              )}
            </div>
          ) : (
            <FileUploadDropzone file={selectedFile} onFileSelect={setSelectedFile} disabled={loading} />
          )}
          {/* Options */}
          <SummaryOptions config={config} onChange={setConfig} disabled={loading || isStreaming} />
          {/* Generate button */}
          <Button
            onClick={handleGenerate}
            disabled={loading || isStreaming || (inputMode === 'paste' ? !pastedText.trim() : !selectedFile)}
            size="lg"
            className="w-full h-12 space-x-2 text-sm font-bold shadow-xl shadow-purple-500/25 bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-700 hover:from-purple-700 hover:to-indigo-700 text-white transition-all active:scale-[0.99]"
          >
            {loading || isStreaming ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Synthesizing Document...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                <span>Generate Summary</span>
              </>
            )}
          </Button>
          {/* Recent Summaries */}
          {recentSummaries.length > 0 && (
            <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs space-y-2.5">
              <div className="flex items-center space-x-2 text-xs font-bold text-foreground mb-2">
                <History className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400" />
                <span>Recent Summaries ({recentSummaries.length})</span>
              </div>
              <div className="divide-y divide-border/60 max-h-48 overflow-y-auto pr-1">
                {recentSummaries.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => {
                      setCurrentSummary(item);
                      setStreamingContent('');
                    }}
                    className={`py-2 px-2 rounded-lg flex items-center justify-between cursor-pointer transition-colors ${
                      currentSummary?.id === item.id
                        ? 'bg-purple-500/10 text-purple-700 dark:text-purple-300 font-bold'
                        : 'hover:bg-muted/60 text-muted-foreground'
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <p className="text-xs font-semibold text-foreground truncate">{item.title}</p>
                      <p className="text-[10px] text-muted-foreground">
                        {item.outputWordCount} words • {item.summaryType}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteSummary(e, item.id)}
                      className="p-1 rounded text-muted-foreground hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors shrink-0"
                      title="Delete from history"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        {/* Right column */}
        <div className="lg:w-3/5">
          <SummaryPanel
            summary={currentSummary}
            streamingContent={streamingContent}
            isStreaming={isStreaming}
            loading={loading}
            onRegenerate={handleGenerate}
            stage={stage}
            error={errorMsg}
            onRetry={handleGenerate}
          />
        </div>
      </div>
    </motion.div>
  );
}
