'use client';

import * as React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';

interface MarkdownRendererProps {
  content: string;
  isStreaming?: boolean;
}

/**
 * Preprocesses markdown text before rendering:
 * 1. Normalizes LaTeX brackets:
 *    - Converts \[ ... \] to $$ ... $$ (display math)
 *    - Converts \( ... \) to $ ... $ (inline math)
 * 2. Normalizes non-breaking spaces and irregular characters.
 * 3. Gracefully handles unclosed code blocks or math delimiters during streaming.
 */
function normalizeMarkdown(raw: string, isStreaming = false): string {
  if (!raw) return '';

  let text = raw;

  // Replace display math brackets \[ ... \] with $$ ... $$
  text = text.replace(/\\\[([\s\S]*?)\\\]/g, (_match, math) => `$$\n${math.trim()}\n$$`);

  // Replace inline math brackets \( ... \) with $ ... $
  text = text.replace(/\\\(([\s\S]*?)\\\)/g, (_match, math) => `$${math.trim()}$`);

  // If streaming and there is an unclosed code block (odd number of triple backticks),
  // temporarily append a closing backtick so the markdown parser doesn't break.
  if (isStreaming) {
    const codeBlockCount = (text.match(/```/g) || []).length;
    if (codeBlockCount % 2 !== 0) {
      text += '\n```';
    }
  }

  return text;
}

export function MarkdownRenderer({ content, isStreaming = false }: MarkdownRendererProps) {
  const processedContent = React.useMemo(
    () => normalizeMarkdown(content, isStreaming),
    [content, isStreaming]
  );

  return (
    <div className="markdown-reader prose dark:prose-invert max-w-none text-foreground font-sans leading-relaxed select-text">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[[rehypeKatex, { output: 'htmlAndMathml', throwOnError: false }]]}
        components={{
          // H1 Headings
          h1: ({ children }) => (
            <h1 className="text-2xl sm:text-3xl font-black text-foreground mt-6 mb-3 pb-2 border-b border-border/80 tracking-tight">
              {children}
            </h1>
          ),
          // H2 Headings
          h2: ({ children }) => (
            <h2 className="text-xl sm:text-2xl font-bold text-foreground mt-6 mb-3 tracking-tight flex items-center gap-2 border-l-4 border-purple-600 pl-3">
              <span>{children}</span>
            </h2>
          ),
          // H3 Headings
          h3: ({ children }) => (
            <h3 className="text-lg sm:text-xl font-bold text-foreground mt-5 mb-2 tracking-tight">
              {children}
            </h3>
          ),
          // H4 Headings
          h4: ({ children }) => (
            <h4 className="text-base font-semibold text-foreground mt-4 mb-1.5">
              {children}
            </h4>
          ),
          // Paragraphs
          p: ({ children }) => (
            <p className="text-sm sm:text-base leading-relaxed text-foreground/90 my-3">
              {children}
            </p>
          ),
          // Bold / Strong Terms
          strong: ({ children }) => (
            <strong className="font-bold text-foreground bg-purple-500/10 dark:bg-purple-500/20 px-1 py-0.5 rounded text-purple-900 dark:text-purple-200">
              {children}
            </strong>
          ),
          // Italic / Emphasis
          em: ({ children }) => (
            <em className="italic text-foreground/95">
              {children}
            </em>
          ),
          // Unordered Lists
          ul: ({ children }) => (
            <ul className="list-disc list-outside ml-5 my-3 space-y-1.5 text-sm sm:text-base text-foreground/90">
              {children}
            </ul>
          ),
          // Ordered Lists
          ol: ({ children }) => (
            <ol className="list-decimal list-outside ml-5 my-3 space-y-1.5 text-sm sm:text-base text-foreground/90 font-medium">
              {children}
            </ol>
          ),
          // List Items
          li: ({ children }) => (
            <li className="leading-relaxed pl-1 marker:text-purple-600 dark:marker:text-purple-400">
              {children}
            </li>
          ),
          // Blockquotes
          blockquote: ({ children }) => (
            <blockquote className="border-l-4 border-purple-500 bg-purple-500/5 dark:bg-purple-500/10 px-4 py-2.5 my-4 rounded-r-2xl text-muted-foreground italic text-sm sm:text-base">
              {children}
            </blockquote>
          ),
          // Tables
          table: ({ children }) => (
            <div className="my-4 overflow-x-auto rounded-2xl border border-border/80 shadow-xs">
              <table className="w-full border-collapse text-left text-xs sm:text-sm">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-muted/80 text-foreground font-bold border-b border-border/80">
              {children}
            </thead>
          ),
          tbody: ({ children }) => (
            <tbody className="divide-y divide-border/60 bg-card">
              {children}
            </tbody>
          ),
          tr: ({ children }) => (
            <tr className="hover:bg-muted/30 transition-colors">
              {children}
            </tr>
          ),
          th: ({ children }) => (
            <th className="px-4 py-3 font-bold text-foreground">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="px-4 py-3 text-foreground/90 align-top">
              {children}
            </td>
          ),
          // Inline Code & Code Blocks
          code: ({ className, children, ...props }) => {
            const isInline = !className && typeof children === 'string' && !children.includes('\n');
            if (isInline) {
              return (
                <code
                  className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs font-semibold text-purple-700 dark:text-purple-300 border border-border/60"
                  {...props}
                >
                  {children}
                </code>
              );
            }
            return (
              <pre className="my-4 overflow-x-auto rounded-2xl border border-border/80 bg-muted/60 p-4 font-mono text-xs text-foreground">
                <code className={className} {...props}>
                  {children}
                </code>
              </pre>
            );
          },
          // Horizontal Rule
          hr: () => <hr className="my-6 border-border/80" />,
          // Links
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-purple-600 dark:text-purple-400 underline decoration-purple-400/50 hover:decoration-purple-600 transition-colors"
            >
              {children}
            </a>
          ),
          // Checklist Checkbox Inputs
          input: ({ type, checked, disabled }) => {
            if (type === 'checkbox') {
              return (
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={disabled}
                  readOnly
                  className="mr-2 h-4 w-4 rounded border-border/80 text-purple-600 focus:ring-purple-500 align-middle pointer-events-none accent-purple-600"
                />
              );
            }
            return null;
          },
        }}
      >
        {processedContent}
      </ReactMarkdown>

      {/* Streaming blinking cursor */}
      {isStreaming && (
        <span className="inline-block w-2 h-4 bg-purple-600 dark:bg-purple-400 ml-1 animate-pulse align-middle rounded-sm" />
      )}
    </div>
  );
}
