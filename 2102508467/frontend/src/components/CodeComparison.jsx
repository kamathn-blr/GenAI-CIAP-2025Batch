import React, { useState } from 'react';

/**
 * CodeComparison Component
 * Displays original and optimised code side by side with one-click copy buttons.
 */
function CodeComparison({ originalCode, optimizedCode, originalComplexity, optimizedComplexity }) {
  const [copiedOriginal, setCopiedOriginal] = useState(false);
  const [copiedOptimized, setCopiedOptimized] = useState(false);

  const handleCopy = (text, type) => {
    navigator.clipboard.writeText(text);
    if (type === 'original') {
      setCopiedOriginal(true);
      setTimeout(() => setCopiedOriginal(false), 2000);
    } else {
      setCopiedOptimized(true);
      setTimeout(() => setCopiedOptimized(false), 2000);
    }
  };

  return (
    <div className="card comparison-card">
      <div className="section-header">
        <h3>Side-by-Side Code Comparison</h3>
        <p className="section-subtitle">
          Compare the original implementation with the AI-optimised version.
        </p>
      </div>

      <div className="comparison-grid">
        {/* Left Column: Original Code */}
        <div className="code-column original-column">
          <div className="column-header">
            <div className="column-title-box">
              <span className="column-title">Original Code</span>
              {originalComplexity && (
                <span className="badge badge-original">
                  {originalComplexity}
                </span>
              )}
            </div>
            <button
              type="button"
              className="copy-btn"
              onClick={() => handleCopy(originalCode, 'original')}
              title="Copy original code"
            >
              {copiedOriginal ? '✓ Copied!' : 'Copy'}
            </button>
          </div>
          <pre className="code-block">
            <code>{originalCode}</code>
          </pre>
        </div>

        {/* Right Column: Optimised Code */}
        <div className="code-column optimized-column">
          <div className="column-header">
            <div className="column-title-box">
              <span className="column-title">Optimised Code</span>
              {optimizedComplexity && (
                <span className="badge badge-optimized">
                  {optimizedComplexity}
                </span>
              )}
            </div>
            <button
              type="button"
              className="copy-btn copy-btn-primary"
              onClick={() => handleCopy(optimizedCode, 'optimized')}
              title="Copy optimised code"
            >
              {copiedOptimized ? '✓ Copied!' : 'Copy'}
            </button>
          </div>
          <pre className="code-block code-block-optimized">
            <code>{optimizedCode}</code>
          </pre>
        </div>
      </div>
    </div>
  );
}

export default CodeComparison;
