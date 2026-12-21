import React, { useState, useEffect, useRef } from 'react';
import Prism from 'prismjs';
import 'prismjs/components/prism-python';
import 'prismjs/components/prism-javascript';
import 'prismjs/components/prism-typescript';
import 'prismjs/components/prism-java';
import 'prismjs/components/prism-c';
import 'prismjs/components/prism-cpp';
import 'prismjs/components/prism-sql';
import 'prismjs/components/prism-go';

const LANGUAGE_FILENAMES = {
  python: 'generated.py',
  javascript: 'generated.js',
  typescript: 'generated.ts',
  java: 'Generated.java',
  cpp: 'generated.cpp',
  c: 'generated.c',
  sql: 'generated.sql',
  go: 'generated.go',
};

const PRISM_LANG_MAP = {
  python: 'python',
  javascript: 'javascript',
  typescript: 'typescript',
  java: 'java',
  cpp: 'cpp',
  c: 'c',
  sql: 'sql',
  go: 'go',
};

export default function CodeViewer({
  code,
  setCode,
  language,
  isLoading,
  isVerifying,
  onVerify,
  isVerified,
  verificationStatus = 'idle', // 'idle' | 'verified' | 'mismatch'
  correctedCode,
  onApplyFix,
  onCopySuccess,
}) {
  const [copied, setCopied] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isCodeEdited, setIsCodeEdited] = useState(false);
  const [animatingCode, setAnimatingCode] = useState(false);
  const codeRef = useRef(null);
  const textareaRef = useRef(null);

  const filename = LANGUAGE_FILENAMES[language] || 'generated.py';
  const prismLang = PRISM_LANG_MAP[language] || 'python';

  // Highlight syntax on code or language change when in preview mode
  useEffect(() => {
    if (code && codeRef.current && !isEditing) {
      Prism.highlightElement(codeRef.current);
      setAnimatingCode(true);
      const timer = setTimeout(() => setAnimatingCode(false), 400);
      return () => clearTimeout(timer);
    }
  }, [code, language, isEditing]);

  // Reset edited flag when verified or when fix is applied
  useEffect(() => {
    if (verificationStatus === 'verified' || verificationStatus === 'mismatch') {
      setIsCodeEdited(false);
    }
  }, [verificationStatus]);

  // Handle manual code change
  const handleCodeChange = (e) => {
    const newCode = e.target.value;
    setCode(newCode);
    setIsCodeEdited(true);
  };

  // Support Tab key indentation inside the textarea
  const handleTextareaKeyDown = (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const textarea = textareaRef.current;
      if (!textarea) return;

      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const value = textarea.value;
      const tabSpaces = '    ';

      const nextVal = value.substring(0, start) + tabSpaces + value.substring(end);
      setCode(nextVal);
      setIsCodeEdited(true);

      setTimeout(() => {
        textarea.selectionStart = textarea.selectionEnd = start + tabSpaces.length;
      }, 0);
    }
  };

  // Handle Copy to clipboard
  const handleCopy = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      if (onCopySuccess) onCopySuccess('Code copied to clipboard');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = code;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // Handle Download file
  const handleDownload = () => {
    if (!code) return;
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    if (onCopySuccess) onCopySuccess(`Downloaded ${filename}`);
  };

  const handleVerifyClick = () => {
    if (!code || isVerifying || isLoading) return;
    onVerify(code);
  };

  // Generate line numbers
  const lines = (code || '').split('\n');
  const lineCount = lines.length || 1;
  const lineNumbers = Array.from({ length: lineCount }, (_, i) => i + 1);

  const hasMismatch = verificationStatus === 'mismatch';
  const showApplyFixBtn = hasMismatch && correctedCode && correctedCode.trim() && correctedCode.trim() !== code.trim();

  return (
    <div className="code-window reveal-on-load">
      {/* Title Bar */}
      <div className="code-window-header">
        <div className="code-window-left">
          <div className="traffic-dots" aria-hidden="true">
            <span className="traffic-dot red" />
            <span className="traffic-dot yellow" />
            <span className="traffic-dot green" />
          </div>
          <div className="file-tab">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
              <polyline points="13 2 13 9 20 9" />
            </svg>
            <span>{filename}</span>
          </div>

          {/* Status Badges */}
          {code && verificationStatus === 'verified' && !isCodeEdited && (
            <span className="code-status-pill verified">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <polyline points="9 12 11 14 15 10" />
              </svg>
              <span>Verified & Tested</span>
            </span>
          )}

          {code && hasMismatch && !isCodeEdited && (
            <span className="code-status-pill mismatch">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <line x1="15" y1="9" x2="9" y2="15" />
                <line x1="9" y1="9" x2="15" y2="15" />
              </svg>
              <span>Logic Mismatch</span>
            </span>
          )}

          {code && isCodeEdited && (
            <span className="code-status-pill edited">
              <span className="pulse-dot-amber" />
              <span>Edited (Unverified)</span>
            </span>
          )}
        </div>

        {code && !isLoading && (
          <div className="code-window-actions">
            {/* APPLY CORRECTED CODE BUTTON (Appears when logic mismatch detected) */}
            {showApplyFixBtn && (
              <button
                type="button"
                className="code-action-btn apply-fix-btn"
                onClick={onApplyFix}
                title="Replace with the AI-corrected code that matches your prompt"
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                <span>Apply Correct Code</span>
              </button>
            )}

            {/* VERIFY BUTTON (Appears when code is edited or when user wants to verify) */}
            {(isCodeEdited || hasMismatch) && (
              <button
                type="button"
                className={`code-action-btn verify-btn ${isVerifying ? 'loading' : ''}`}
                onClick={handleVerifyClick}
                disabled={isVerifying || isLoading}
                title="Verify code logic against prompt and check for errors"
              >
                {isVerifying ? (
                  <>
                    <span className="spinner-sm" />
                    <span>Verifying...</span>
                  </>
                ) : (
                  <>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                      <polyline points="9 12 11 14 15 10" />
                    </svg>
                    <span>Verify Code</span>
                  </>
                )}
              </button>
            )}

            {/* Toggle Edit / Preview Mode */}
            <button
              type="button"
              className={`code-action-btn edit-toggle-btn ${isEditing ? 'active' : ''}`}
              onClick={() => setIsEditing(!isEditing)}
              title={isEditing ? 'Switch to syntax-highlighted preview' : 'Edit code in-place'}
            >
              {isEditing ? (
                <>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                  <span>Preview</span>
                </>
              ) : (
                <>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" />
                  </svg>
                  <span>Edit code</span>
                </>
              )}
            </button>

            {/* Copy Button */}
            <button
              type="button"
              className={`code-action-btn ${copied ? 'copied' : ''}`}
              onClick={handleCopy}
              aria-label={copied ? 'Code copied' : 'Copy code to clipboard'}
            >
              {copied ? (
                <>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </svg>
                  <span>Copy</span>
                </>
              )}
            </button>

            {/* Download Button */}
            <button
              type="button"
              className="code-action-btn"
              onClick={handleDownload}
              aria-label={`Download ${filename}`}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              <span>Download</span>
            </button>
          </div>
        )}
      </div>

      {/* Code Content Area */}
      <div className="code-content-wrapper">
        {isLoading ? (
          /* Shimmer Skeleton */
          <div className="code-skeleton-wrapper" aria-label="Loading code">
            <div className="skeleton-line" style={{ width: '45%' }} />
            <div className="skeleton-line" style={{ width: '70%' }} />
            <div className="skeleton-line" style={{ width: '85%' }} />
            <div className="skeleton-line" style={{ width: '60%' }} />
            <div className="skeleton-line" style={{ width: '90%' }} />
            <div className="skeleton-line" style={{ width: '40%' }} />
            <div className="skeleton-line" style={{ width: '75%' }} />
            <div className="skeleton-line" style={{ width: '55%' }} />
          </div>
        ) : code ? (
          <>
            {/* Line numbers column */}
            <div className="line-numbers-col" aria-hidden="true">
              {lineNumbers.map((num) => (
                <div key={num}>{num}</div>
              ))}
            </div>

            {/* In Edit Mode: Interactive Monospace Textarea */}
            {isEditing ? (
              <textarea
                ref={textareaRef}
                className="code-editor-textarea"
                value={code}
                onChange={handleCodeChange}
                onKeyDown={handleTextareaKeyDown}
                spellCheck="false"
                autoCapitalize="off"
                autoComplete="off"
                placeholder="Type or edit your code here..."
                aria-label="Editable source code"
              />
            ) : (
              /* In Preview Mode: Syntax Highlighted Prism Block */
              <div
                className="code-display-container"
                onClick={() => setIsEditing(true)}
                title="Click to edit code"
              >
                <pre className={`code-display-block ${animatingCode ? 'code-typewriter-enter' : ''}`}>
                  <code ref={codeRef} className={`language-${prismLang}`}>
                    {code}
                  </code>
                </pre>
              </div>
            )}
          </>
        ) : (
          /* Empty State */
          <div className="code-empty-state">
            <div className="empty-state-icon">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="16 18 22 12 16 6" />
                <polyline points="8 6 2 12 8 18" />
              </svg>
            </div>
            <div className="empty-state-title">No code generated yet</div>
            <div className="empty-state-text">
              Describe what code you need on the left, pick your target language, and click "Generate code".
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
