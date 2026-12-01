import * as React from 'react';

import {
  AlertTriangle,
  Copy,
  Check,
  Download,
  RefreshCw,
  Sparkles,
  FileDown,
  Clock,
  BookOpen,
  Printer,
  Loader2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/toast';
import { SavedSummary } from '@/types';
import { MarkdownRenderer } from './MarkdownRenderer';

// Export libraries for PDF and DOCX generation
import { jsPDF } from 'jspdf';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import {
  Document,
  Packer,
  Paragraph,
  HeadingLevel,
  TextRun,
  AlignmentType,
  Table,
  TableRow,
  TableCell,
  WidthType,
} from 'docx';
import { saveAs } from 'file-saver';

interface SummaryPanelProps {
  summary: SavedSummary | null;
  streamingContent?: string;
  isStreaming?: boolean;
  loading: boolean;
  onRegenerate: () => void;
  // UI enhancements
  stage?: string;
  error?: string;
  onRetry?: () => void;
}

export function SummaryPanel({
  summary,
  streamingContent = '',
  isStreaming = false,
  loading,
  onRegenerate,
  stage,
  error,
  onRetry,
}: SummaryPanelProps) {
  const { toast } = useToast();
  const [copied, setCopied] = React.useState(false);

  const displayContent = isStreaming ? streamingContent : summary?.content || '';
  const wordCount = displayContent.split(/\s+/).filter(Boolean).length;
  const readingTime = Math.max(1, Math.ceil(wordCount / 200));
  const displayType = summary?.summaryType ? summary.summaryType.replace(/_/g, ' ') : 'Summary';

  // ----- Action Handlers -----
  const handleCopy = () => {
    if (!displayContent) return;
    navigator.clipboard.writeText(displayContent);
    setCopied(true);
    toast('Formatted summary copied to clipboard!', 'info');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadTxt = () => {
    if (!displayContent) return;
    const cleanText = displayContent
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/\*(.*?)\*/g, '$1')
      .replace(/\[\s*\]/g, '•')
      .replace(/\[x\]/gi, '✓');
    const title = summary?.title || 'Document Summary';
    const blob = new Blob([`${title}\n${'='.repeat(title.length)}\n\n${cleanText}`], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-summary.txt`;
    link.click();
    URL.revokeObjectURL(url);
    toast('Downloaded as plain text file (.txt)', 'success');
  };

  const handleDownloadMd = () => {
    if (!displayContent) return;
    const title = summary?.title || 'Document Summary';
    const blob = new Blob([`# ${title}\n\n${displayContent}`], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-summary.md`;
    link.click();
    URL.revokeObjectURL(url);
    toast('Downloaded as Markdown document (.md)', 'success');
  };

  const handlePrint = () => {
    if (!displayContent) return;
    window.print();
  };

  // New helper to convert markdown to structured HTML with CSS for PDF
  /**
   * Convert markdown into an HTML string that contains inline CSS
   * for proper styling when rendered by jsPDF. The CSS defines fonts,
   * heading sizes, table borders, list spacing and ensures arrows
   * and other Unicode symbols render correctly.
   */
  // Convert markdown to HTML for export (used by PDF and DOCX)
  // Returns raw HTML (no outer <html> wrapper) suitable for jsPDF.html()
  const pdfExportStyles = `<style>
  body, div, p, span, li, td, th, strong, b, h1, h2, h3, h4, h5, h6 { color: #222222 !important; }
  a { color: #1e40af !important; }
  table { border-collapse: collapse; width: 100%; }
  th, td { border: 1px solid #CCCCCC; padding: 4px; }
  code { background: #f5f5f5; color: #222222; padding: 2px 4px; border-radius: 3px; }
  pre { background: #f5f5f5; color: #222222; padding: 8px; border-radius: 4px; overflow-x: auto; }
  /* Layout improvements */
  body { margin: 0; padding: 20mm 15mm; font-family: Helvetica, Arial, sans-serif; line-height: 1.5; }
  h1, h2, h3 { break-after: avoid; page-break-after: avoid; margin-top: 12pt; margin-bottom: 6pt; }
  p, li { orphans: 3; widows: 3; margin-bottom: 6pt; }
  table, tr { break-inside: avoid; page-break-inside: avoid; }
  td, th { word-break: break-word; overflow-wrap: break-word; }
  * { box-sizing: border-box; }
</style>`;

  const markdownToStyledHtml = async (md: string): Promise<string> => {
    // Clean up common formatting artifacts before markdown conversion
    // Remove stray square brackets around bold markers and generic placeholders
    let cleaned = md.replace(/\[(\*\*?[^\]]+\*\*?)\]/g, '$1');
    // Insert space between lowercase and uppercase letters (e.g., "Techniquesfor" → "Techniques for")
    cleaned = cleaned.replace(/([a-z])([A-Z])/g, '$1 $2');
    // Ensure a space after punctuation when missing due to line joins
    cleaned = cleaned.replace(/([.,;!?:])([^\s])/g, '$1 $2');
    // Collapse multiple line breaks into a single one
    cleaned = cleaned.replace(/\n{2,}/g, '\n');
    // Strip LaTeX delimiters – we keep the raw text (no $ symbols) to avoid corrupted symbols in the exported document.
    const stripMath = (text: string) =>
      text.replace(/\$\$(.*?)\$\$/gs, '$1').replace(/\$(.*?)\$/gs, '$1');
    const safeMd = stripMath(cleaned);
    const rawHtml = await marked(safeMd);
    // Wrap the generated HTML with explicit PDF export styles to ensure readable dark text on white background
    return `${pdfExportStyles}<div style="color:#222222; background:#ffffff;">${rawHtml}</div>`;
  };

  /** Render the styled HTML into a jsPDF document, then add the common header/footer. */

  const renderPdfFromHtml = async (doc: any, html: string) => {
    return new Promise<void>((resolve, reject) => {
      const pageWidth = doc.internal.pageSize.getWidth();
      const margin = 15;
      const contentWidth = pageWidth - margin * 2;

      doc.html(html, {
        width: contentWidth,
        windowWidth: 794,
        autoPaging: 'text',
        margin: [35, margin, 25, margin],

        html2canvas: {
          scale: 1,
          backgroundColor: '#ffffff',
          useCORS: true,
        },

        callback: () => resolve(),
      });
    });
  };

  /** Convert HTML DOM to docx elements, handling headings, paragraphs, lists, and tables. */
  const htmlToDocxElements = (html: string): Paragraph[] => {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    const elements: Paragraph[] = [];

    // Helper to push a paragraph with optional heading level
    const pushParagraph = (children: ChildNode[], heading?: any) => {
      const runs: TextRun[] = [];
      const processNode = (node: ChildNode) => {
        if (node.nodeType === Node.TEXT_NODE) {
          const txt = (node as Text).nodeValue || '';
          if (txt) runs.push(new TextRun({ text: txt }));
        } else if (node.nodeType === Node.ELEMENT_NODE) {
          const el = node as HTMLElement;
          const tag = el.tagName.toUpperCase();
          if (tag === 'STRONG' || tag === 'B') {
            runs.push(new TextRun({ text: el.textContent ?? '', bold: true }));
          } else if (tag === 'EM' || tag === 'I') {
            runs.push(new TextRun({ text: el.textContent ?? '', italics: true }));
          } else {
            // Recurse for other element types (e.g., spans)
            el.childNodes.forEach(processNode);
          }
        }
      };
      children.forEach(processNode);
      elements.push(new Paragraph({ children: runs, heading }));
    };

    const walkNode = (node: ChildNode) => {
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const el = node as HTMLElement;
      switch (el.tagName) {
        case 'H1':
          pushParagraph([el], HeadingLevel.TITLE);
          break;
        case 'H2':
          pushParagraph([el], HeadingLevel.HEADING_1);
          break;
        case 'H3':
          pushParagraph([el], HeadingLevel.HEADING_2);
          break;
        case 'P':
          pushParagraph(Array.from(el.childNodes), undefined);
          break;
        case 'UL':
          el.querySelectorAll('li').forEach((li) => {
            pushParagraph([li], undefined);
          });
          break;
        case 'OL':
          let idx = 1;
          el.querySelectorAll('li').forEach((li) => {
            const prefix = `${idx++}. `;
            const runs: TextRun[] = [new TextRun({ text: prefix })];
            const processLi = (node: ChildNode) => {
              if (node.nodeType === Node.TEXT_NODE) {
                runs.push(new TextRun({ text: (node as Text).nodeValue || '' }));
              } else if (node.nodeType === Node.ELEMENT_NODE) {
                const e = node as HTMLElement;
                if (e.tagName === 'STRONG' || e.tagName === 'B') {
                  runs.push(new TextRun({ text: e.textContent ?? '', bold: true }));
                } else if (e.tagName === 'EM' || e.tagName === 'I') {
                  runs.push(new TextRun({ text: e.textContent ?? '', italics: true }));
                } else {
                  e.childNodes.forEach(processLi);
                }
              }
            };
            li.childNodes.forEach(processLi);
            elements.push(new Paragraph({ children: runs }));
          });
          break;
        case 'TABLE':
          const rows: string[][] = [];
          const tableRows = el.querySelectorAll('tr');
          tableRows.forEach((tr) => {
            const cells: string[] = [];
            tr.querySelectorAll('th, td').forEach((cell) => {
              cells.push(cell.textContent?.trim() ?? '');
            });
            rows.push(cells);
          });
          const table = new Table({
            rows: rows.map((cells, i) =>
              new TableRow({
                children: cells.map((c) =>
                  new TableCell({
                    children: [new Paragraph(c)],
                    shading: i === 0 ? { fill: 'E0E0E0' } : undefined,
                  })
                ),
              })
            ),
            width: { size: 100, type: WidthType.PERCENTAGE },
          });
          // @ts-ignore – docx.Document accepts tables via 'children' array.
          (elements as any).push(table);
          break;
        default:
          el.childNodes.forEach(walkNode);
          break;
      }
    };

    doc.body.childNodes.forEach(walkNode);
    return elements;
  };

  /** Updated PDF download handler using the new helpers */
  const handleDownloadPdf = async () => {
    if (!displayContent) return;
    const html = await markdownToStyledHtml(displayContent);
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    // Cover page – title, summary type, and date
    doc.setFontSize(24);
    doc.setFont('helvetica', 'bold');
    const titleText = summary?.title || 'Document Summary';
    doc.text(titleText, 40, 80);
    doc.setFontSize(14);
    doc.setFont('helvetica', 'normal');
    const metaYStart = 110;
    const summaryType = summary?.summaryType ? summary.summaryType.replace(/_/g, ' ') : 'Summary';
    doc.text(`Summary type: ${summaryType}`, 40, metaYStart);
    doc.text(`Generated on ${new Date().toLocaleDateString()}`, 40, metaYStart + 20);
    // Add header/footer for later pages
    addPdfHeaderFooter(doc, 1);
    // Render the rest of the content starting a new page
    doc.addPage();
    await renderPdfFromHtml(doc, html);
    // After rendering, ensure headers/footers on all pages
    const total = doc.getNumberOfPages();
    for (let i = 1; i <= total; i++) {
      doc.setPage(i);
      addPdfHeaderFooter(doc, i);
    }
    const fileName = `${(summary?.title || 'summary')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')}-summary.pdf`;
    doc.save(fileName);
    toast('PDF downloaded', 'success');
  };

  /** Updated DOCX download handler using the new HTML‑to‑docx conversion */
  const handleDownloadDocx = async () => {
    if (!displayContent) return;
    const html = await markdownToStyledHtml(displayContent);
    const elements = htmlToDocxElements(html);
    const doc = new Document({ sections: [{ children: elements }] });
    const blob = await Packer.toBlob(doc);
    const fileName = `${(summary?.title || 'summary')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')}-summary.docx`;
    saveAs(blob, fileName);
    toast('Word document downloaded', 'success');
  };

  // ----- original helper functions kept below -----
  const addPdfHeaderFooter = (doc: any, pageNumber: number) => {
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 40;
    // Header with branding
    doc.setFontSize(9);
    doc.setTextColor('#555555');
    doc.text('Summora AI', pageWidth / 2, margin / 2, { align: 'center' });
    // Footer with page number
    doc.text(`Page ${pageNumber}`, pageWidth - margin, doc.internal.pageSize.getHeight() - margin / 2, {
      align: 'right',
    });
  };

  // ----- Loading / Error UI -----
  if (loading) {
    if (error) {
      return (
        <div className="rounded-3xl border border-dashed border-red-400/50 bg-card/60 p-8 flex flex-col items-center justify-center min-h-[520px] text-center space-y-4">
          <div className="h-14 w-14 rounded-2xl bg-red-100 flex items-center justify-center text-red-600 shadow-lg animate-bounce">
            <AlertTriangle className="h-7 w-7" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-foreground">Error</h3>
            <p className="text-xs text-muted-foreground max-w-sm">{error}</p>
          </div>
          {onRetry && (
            <Button variant="outline" size="sm" onClick={onRetry} className="mt-2">
              Retry
            </Button>
          )}
        </div>
      );
    }
    return (
      <div className="rounded-3xl border border-dashed border-purple-400/50 dark:border-purple-800/50 bg-card/60 p-8 flex flex-col items-start space-y-4 min-h-[520px]">
        <h3 className="text-base font-bold text-foreground">Generating your summary</h3>
        <Badge variant="default" className="bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200 px-2 py-0.5 rounded-md text-xs font-medium">
          Processing
        </Badge>
        <div className="mt-4 w-full max-w-md space-y-3">
          {/* Stage 1: Document uploaded */}
          <div className="flex items-center space-x-2">
            {stage && stage !== 'Preparing summary' ? (
              <Check className="h-5 w-5 text-emerald-500" />
            ) : (
              <Loader2 className="h-5 w-5 animate-spin text-purple-600" />
            )}
            <span className="text-sm text-foreground">Document uploaded successfully</span>
          </div>
          {/* Stage 2: Extracting document text */}
          <div className="flex items-center space-x-2">
            {stage === 'Extracting document text' ? (
              <Loader2 className="h-5 w-5 animate-spin text-purple-600" />
            ) : (stage && stage !== 'Extracting document text' && stage !== 'Generating AI summary' && stage !== 'Summary completed' ? (
              <Check className="h-5 w-5 text-emerald-500" />
            ) : null)}
            <span className="text-sm text-foreground">Extracting document text</span>
          </div>
          {/* Stage 3: Generating AI summary */}
          <div className="flex items-center space-x-2">
            {stage === 'Generating AI summary' ? (
              <Loader2 className="h-5 w-5 animate-spin text-purple-600" />
            ) : (stage === 'Summary completed' ? (
              <Check className="h-5 w-5 text-emerald-500" />
            ) : null)}
            <span className="text-sm text-foreground">Generating AI summary...</span>
          </div>
          {/* Progress bar */}
          <div className="mt-2 w-full h-2 bg-muted rounded-full overflow-hidden">
            <div
              className={`h-full bg-purple-600 transition-all duration-500 ${stage && stage !== 'Summary completed' ? 'animate-pulse' : ''}`}
              style={{
                width: (() => {
                  switch (stage) {
                    case 'Extracting document text':
                      return '33%';
                    case 'Generating AI summary':
                      return '66%';
                    case 'Summary completed':
                      return '100%';
                    default:
                      return '0%';
                  }
                })(),
              }}
            ></div>
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            The summarization process may take a few seconds depending on document size.
          </p>
        </div>
      </div>
    );
  }

  // ----- Empty State -----
  if (!summary && !isStreaming && !displayContent) {
    return (
      <div className="rounded-3xl border border-dashed border-border bg-card/40 p-8 flex flex-col items-center justify-center min-h-[520px] text-center space-y-4">
        <div className="h-12 w-12 rounded-2xl bg-muted flex items-center justify-center text-muted-foreground shadow-xs">
          <Sparkles className="h-6 w-6" />
        </div>
        <div className="space-y-1">
          <h3 className="text-base font-bold text-foreground">No Summary Generated Yet</h3>
          <p className="text-xs text-muted-foreground max-w-sm">
            Paste text or drop a PDF, DOCX, or TXT file on the left, customize your preferences, and click "Generate Summary".
          </p>
        </div>
      </div>
    );
  }

  // ----- Main UI -----
  const reductionPercent = summary?.inputWordCount
    ? Math.max(
      0,
      Math.round(((summary.inputWordCount - wordCount) / summary.inputWordCount) * 100)
    )
    : null;

  return (
    <div className="rounded-3xl border border-border/80 bg-card shadow-sm overflow-hidden flex flex-col min-h-[520px] transition-all">
      {/* Header */}
      <div className="p-5 border-b border-border/80 bg-card/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center space-x-2">
            <Badge variant="indigo" className="text-[10px] font-bold uppercase tracking-wider capitalize">
              {displayType}
            </Badge>
            {isStreaming && (
              <span className="inline-flex items-center space-x-1 text-[10px] text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-md">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>Streaming</span>
              </span>
            )}
          </div>
          <h2 className="text-base sm:text-lg font-bold text-foreground truncate">
            {summary?.title || (isStreaming ? 'Streaming AI Synthesis...' : 'Generated Summary')}
          </h2>
        </div>
        {/* Action Controls */}
        <div className="flex items-center space-x-1.5 flex-wrap shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={handleCopy}
            disabled={!displayContent}
            className="h-8 space-x-1.5 text-xs font-semibold"
            title="Copy to clipboard"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleDownloadTxt}
            disabled={!displayContent || isStreaming}
            className="h-8 space-x-1.5 text-xs font-semibold"
            title="Download clean plain text"
          >
            <Download className="h-3.5 w-3.5" />
            <span>.TXT</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleDownloadMd}
            disabled={!displayContent || isStreaming}
            className="h-8 space-x-1.5 text-xs font-semibold"
            title="Download Markdown file"
          >
            <FileDown className="h-3.5 w-3.5" />
            <span>.MD</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleDownloadPdf}
            disabled={!displayContent || isStreaming}
            className="h-8 space-x-1.5 text-xs font-semibold"
            title="Download PDF"
          >
            <Download className="h-3.5 w-3.5" />
            <span>.PDF</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleDownloadDocx}
            disabled={!displayContent || isStreaming}
            className="h-8 space-x-1.5 text-xs font-semibold"
            title="Download Word Document"
          >
            <FileDown className="h-3.5 w-3.5" />
            <span>.DOCX</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handlePrint}
            disabled={!displayContent || isStreaming}
            className="h-8 space-x-1.5 text-xs font-semibold hidden md:inline-flex"
            title="Print or Save as PDF"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print</span>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={onRegenerate}
            disabled={loading || isStreaming}
            className="h-8 px-2 text-xs"
            title="Regenerate summary"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
      {/* Metrics Bar */}
      <div className="px-5 py-2.5 border-b border-border/60 bg-muted/20 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
        <div className="flex items-center space-x-4">
          <div className="flex items-center space-x-1.5">
            <BookOpen className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400" />
            <span>
              <strong className="text-foreground">{wordCount.toLocaleString()}</strong> words
            </span>
          </div>
          <div className="flex items-center space-x-1.5">
            <Clock className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400" />
            <span>~{readingTime} min read</span>
          </div>
        </div>
        {reductionPercent !== null && (
          <div className="flex items-center space-x-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
            <span>{reductionPercent}% more concise than source</span>
          </div>
        )}
      </div>
      {/* Content */}
      <div className="p-6 md:p-8 overflow-y-auto max-h-[660px]">
        <MarkdownRenderer content={displayContent} isStreaming={isStreaming} />
      </div>
    </div>
  );
}
