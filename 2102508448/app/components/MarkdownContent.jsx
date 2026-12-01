'use client';

import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

function isSafeLinkUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function renderInlineMarkdown(text, keyPrefix = 'md') {
  const input = String(text || '');
  const tokenRe = /(`[^`]+`|\*\*[^*\n]+?\*\*|\*[^*\s][^*\n]*?\*|\[[^\]\n]+\]\([^)\s]+\))/g;
  const parts = [];
  let lastIndex = 0;
  let match;
  let tokenIdx = 0;

  while ((match = tokenRe.exec(input)) !== null) {
    if (match.index > lastIndex) {
      parts.push(
        <React.Fragment key={`${keyPrefix}-t-${tokenIdx++}`}>
          {input.slice(lastIndex, match.index)}
        </React.Fragment>
      );
    }
    const token = match[0];
    const key = `${keyPrefix}-m-${tokenIdx++}`;
    if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code key={key} className="px-1 py-0.5 rounded t-subtle font-mono text-[0.92em]">
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={key} className="font-semibold">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      parts.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]\n]+)\]\(([^)\s]+)\)$/);
      if (linkMatch && isSafeLinkUrl(linkMatch[2])) {
        const external = /^https?:\/\//i.test(linkMatch[2]);
        parts.push(
          <a
            key={key}
            href={linkMatch[2]}
            target={external ? '_blank' : undefined}
            rel={external ? 'noopener noreferrer' : undefined}
            className="text-orange-400 hover:underline font-medium"
          >
            {linkMatch[1]}
          </a>
        );
      } else {
        parts.push(<React.Fragment key={key}>{token}</React.Fragment>);
      }
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < input.length) {
    parts.push(<React.Fragment key={`${keyPrefix}-end`}>{input.slice(lastIndex)}</React.Fragment>);
  }

  return parts.length > 0 ? parts : input;
}

function CodeBlock({ language, code }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (navigator?.clipboard?.writeText) {
      void navigator.clipboard.writeText(code);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="rounded overflow-hidden border border-[var(--border-color)] my-1.5">
      <div
        className="px-2.5 py-1 flex items-center justify-between text-[10px] font-mono t-border-b"
        style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
      >
        <span>{language || 'code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 opacity-80 hover:opacity-100 cursor-pointer"
          title="Copy snippet"
        >
          {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre
        className="p-2.5 overflow-x-auto font-mono text-[11px] leading-relaxed"
        style={{ backgroundColor: 'var(--bg-editor)' }}
      >
        <code>{code}</code>
      </pre>
    </div>
  );
}

function splitTableCells(line) {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isTableSeparatorLine(line) {
  const cells = splitTableCells(line);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function parseMarkdownBlocks(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code blocks (```lang ... ```)
    const fenceOpen = trimmed.match(/^```([a-zA-Z0-9_+-]*)\s*$/);
    if (fenceOpen) {
      const language = fenceOpen[1] || 'code';
      const codeLines = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length && lines[i].trim().startsWith('```')) {
        i += 1;
      }
      blocks.push({ type: 'code', language, code: codeLines.join('\n') });
      continue;
    }

    // Horizontal rule
    if (/^(?:---+|===+|\*\*\*+)$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    // Heading (#..####)
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      blocks.push({ type: 'heading', level: headingMatch[1].length, text: headingMatch[2] });
      i += 1;
      continue;
    }

    // Markdown table (header + |---| separator + rows)
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1])) {
      const headers = splitTableCells(trimmed);
      const rows = [];
      i += 2;
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
        rows.push(splitTableCells(lines[i]));
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ type: 'blockquote', text: quoteLines.join('\n') });
      continue;
    }

    // Bullet or numbered list group
    if (/^\s*(?:[-*]\s+|\d+[.)]\s+)/.test(rawLine)) {
      const items = [];
      while (i < lines.length && /^\s*(?:[-*]\s+|\d+[.)]\s+)/.test(lines[i])) {
        const line = lines[i];
        const indentSpaces = (line.match(/^\s*/) || [''])[0].replace(/\t/g, '    ').length;
        const depth = Math.min(2, Math.floor(indentSpaces / 2));
        const ordered = line.match(/^\s*(\d+)[.)]\s+(.+)$/);
        if (ordered) {
          items.push({ ordered: true, marker: `${ordered[1]}.`, text: ordered[2], depth });
        } else {
          const bullet = line.match(/^\s*[-*]\s+(.+)$/);
          items.push({ ordered: false, marker: '•', text: bullet ? bullet[1] : line.trim(), depth });
        }
        i += 1;
      }
      blocks.push({ type: 'list', items });
      continue;
    }

    // Paragraph lines
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^```/.test(lines[i].trim()) &&
      !/^#{1,4}\s+/.test(lines[i].trim()) &&
      !/^(?:---+|===+|\*\*\*+)$/.test(lines[i].trim()) &&
      !/^\s*(?:[-*]\s+|\d+[.)]\s+)/.test(lines[i]) &&
      !lines[i].trim().startsWith('>') &&
      !(lines[i].includes('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1]))
    ) {
      paraLines.push(lines[i].trimEnd());
      i += 1;
    }
    blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
  }

  return blocks;
}

export default function MarkdownContent({ text = '', className = '' }) {
  const blocks = parseMarkdownBlocks(text);

  if (blocks.length === 0) return null;

  return (
    <div className={`space-y-2 leading-relaxed font-sans ${className}`}>
      {blocks.map((block, idx) => {
        if (block.type === 'code') {
          return <CodeBlock key={idx} language={block.language} code={block.code} />;
        }
        if (block.type === 'hr') {
          return <hr key={idx} className="border-[var(--border-color)] my-2" />;
        }
        if (block.type === 'heading') {
          const cls =
            block.level === 1
              ? 'text-sm font-bold pt-1'
              : block.level === 2
              ? 'text-[13px] font-bold pt-1'
              : 'text-xs font-semibold pt-0.5 text-orange-400';
          return (
            <h4 key={idx} className={cls}>
              {renderInlineMarkdown(block.text, `h-${idx}`)}
            </h4>
          );
        }
        if (block.type === 'blockquote') {
          return (
            <blockquote
              key={idx}
              className="border-l-2 border-orange-500/60 pl-3 py-0.5 opacity-90 italic whitespace-pre-wrap"
            >
              {renderInlineMarkdown(block.text, `q-${idx}`)}
            </blockquote>
          );
        }
        if (block.type === 'table') {
          return (
            <div key={idx} className="overflow-x-auto rounded border border-[var(--border-color)] my-1">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="t-border-b" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                    {block.headers.map((h, hIdx) => (
                      <th key={hIdx} className="px-2.5 py-1.5 font-semibold">
                        {renderInlineMarkdown(h, `th-${idx}-${hIdx}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                  {block.rows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {block.headers.map((_, cIdx) => (
                        <td key={cIdx} className="px-2.5 py-1.5">
                          {renderInlineMarkdown(row[cIdx] || '', `td-${idx}-${rIdx}-${cIdx}`)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        if (block.type === 'list') {
          return (
            <div key={idx} className="space-y-1">
              {block.items.map((item, itemIdx) => {
                const padCls = item.depth === 2 ? 'pl-8' : item.depth === 1 ? 'pl-5' : 'pl-2';
                return (
                  <div key={itemIdx} className={`flex items-start gap-2 ${padCls}`}>
                    <span className={item.ordered ? 'font-mono text-[11px] opacity-80 shrink-0' : 'text-orange-400 shrink-0'} aria-hidden="true">
                      {item.marker}
                    </span>
                    <span className="min-w-0 break-words">
                      {renderInlineMarkdown(item.text, `li-${idx}-${itemIdx}`)}
                    </span>
                  </div>
                );
              })}
            </div>
          );
        }
        return (
          <p key={idx} className="break-words">
            {renderInlineMarkdown(block.text, `p-${idx}`)}
          </p>
        );
      })}
    </div>
  );
}
