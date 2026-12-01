import React from 'react';
import CodeComparison from './CodeComparison';

/**
 * ResultView Component
 * Displays mathematical Big-O complexity derivations, case comparisons (Best/Average/Worst),
 * line-by-line cost accounting, space breakdown, optimizations, and side-by-side code diff.
 */
function ResultView({ result, originalCode }) {
  if (!result) return null;

  const {
    summary,
    time_complexity = {},
    space_complexity = {},
    inefficiencies = [],
    optimized_code,
    optimized_time_complexity,
    optimized_space_complexity,
    optimization_explanation = [],
    already_optimal,
    assumptions = [],
    confidence,
    disclaimer,
    provider = 'gemini',
    fallback_used = false,
    fallback_reason
  } = result;

  const isGroqFallback = provider === 'groq' || fallback_used;

  // Safe extractions with fallbacks for backward compatibility
  const worstTime = time_complexity?.worst || time_complexity?.notation || 'N/A';
  const bestTime = time_complexity?.best || worstTime;
  const avgTime = time_complexity?.average || worstTime;

  const worstSpace = space_complexity?.worst || space_complexity?.notation || 'N/A';
  const auxSpace = space_complexity?.auxiliary || worstSpace;
  const inputSpace = space_complexity?.input_space || 'O(n)';

  const derivation = time_complexity?.derivation || {};
  const lineAnalysis = time_complexity?.line_analysis || [];
  const spaceDerivation = space_complexity?.derivation || [];

  return (
    <div className="results-container">
      {/* 1. Summary Card */}
      <div className="card result-card">
        <div className="card-header-row">
          <h3 className="card-title">Code Summary &amp; Overview</h3>
          <div className="header-badges-group">
            {isGroqFallback && (
              <span
                className="provider-badge provider-groq"
                title={fallback_reason ? `Gemini failed (${fallback_reason}). Recovered via GroqCloud.` : "Analysed using GroqCloud fallback."}
              >
                ⚡ Analysed by Groq (fallback)
              </span>
            )}
            {confidence && (
              <span className={`confidence-badge confidence-${confidence}`}>
                Confidence: {confidence.toUpperCase()}
              </span>
            )}
          </div>
        </div>
        <p className="summary-text">{summary}</p>

        {already_optimal && (
          <div className="optimal-notice">
            <span className="notice-icon">✨</span>
            <div>
              <strong>Already Optimal:</strong> This code already executes at asymptotic theoretical limits.
              No unnecessary algorithmic rewrites were introduced.
            </div>
          </div>
        )}
      </div>

      {/* 2. Mathematical Time Complexity Section */}
      <div className="card result-card">
        <div className="card-header-row">
          <div>
            <h3 className="card-title">Mathematical Time Complexity Analysis</h3>
            <p className="card-subtitle">
              Rigorous Big-O case evaluation and formal algorithmic derivation.
            </p>
          </div>
        </div>

        {/* Best / Average / Worst Case Table */}
        <div className="complexity-table-wrapper">
          <table className="complexity-cases-table">
            <thead>
              <tr>
                <th>Case</th>
                <th>Complexity</th>
                <th>Triggering Input Condition</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><span className="case-tag tag-best">Best Case (Ω / O)</span></td>
                <td><strong className="mono-badge badge-green">{bestTime}</strong></td>
                <td>
                  {time_complexity?.case_explanation?.best ||
                   'Optimal input arrangement requiring minimal operations.'}
                </td>
              </tr>
              <tr>
                <td><span className="case-tag tag-avg">Average Case (Θ / O)</span></td>
                <td><strong className="mono-badge badge-blue">{avgTime}</strong></td>
                <td>
                  {time_complexity?.case_explanation?.average ||
                   'Expected runtime across typical input distributions.'}
                </td>
              </tr>
              <tr>
                <td><span className="case-tag tag-worst">Worst Case (O)</span></td>
                <td><strong className="mono-badge badge-red">{worstTime}</strong></td>
                <td>
                  {time_complexity?.case_explanation?.worst ||
                   'Adversarial or worst-case input triggering maximum operations.'}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Mathematical Derivation Box */}
        <div className="derivation-box">
          <div className="derivation-header">
            <span className="derivation-label">📐 Mathematical Derivation</span>
            <span className="derivation-method-tag">
              Method: {derivation?.method || "Summation of loop costs"}
            </span>
          </div>

          {derivation?.recurrence && (
            <div className="recurrence-box">
              <span className="recurrence-label">Recurrence Relation:</span>
              <code className="recurrence-code">{derivation.recurrence}</code>
            </div>
          )}

          {derivation?.steps && derivation.steps.length > 0 && (
            <ol className="derivation-steps-list">
              {derivation.steps.map((step, idx) => (
                <li key={idx} className="derivation-step-item">
                  <span className="step-number">{idx + 1}.</span>
                  <code className="step-text">{step}</code>
                </li>
              ))}
            </ol>
          )}

          <div className="derivation-result">
            <span>Formal Asymptotic Result:</span>
            <strong className="result-notation">
              {derivation?.result || worstTime}
            </strong>
          </div>
        </div>

        {/* Line-by-Line Complexity Accounting */}
        {lineAnalysis.length > 0 && (
          <div className="line-analysis-section">
            <h4 className="sub-section-title">📊 Line-by-Line Complexity Cost</h4>
            <div className="table-responsive">
              <table className="line-analysis-table">
                <thead>
                  <tr>
                    <th style={{ width: '80px' }}>Line #</th>
                    <th>Code Statement</th>
                    <th style={{ width: '100px' }}>Cost / Exec</th>
                    <th style={{ width: '110px' }}>Times Executed</th>
                    <th style={{ width: '100px' }}>Total Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {lineAnalysis.map((row, idx) => (
                    <tr key={idx}>
                      <td className="line-number-cell">{row.line ?? (idx + 1)}</td>
                      <td className="line-code-cell">
                        <code>{row.code}</code>
                      </td>
                      <td className="line-metric-cell"><span className="cost-tag">{row.cost}</span></td>
                      <td className="line-metric-cell">{row.times}</td>
                      <td className="line-metric-cell"><strong>{row.total}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* 3. Space Complexity Section */}
      <div className="card result-card">
        <h3 className="card-title">Space Complexity &amp; Memory Allocation</h3>
        <p className="card-subtitle">
          Auxiliary memory overhead vs. input storage requirements.
        </p>

        <div className="space-metrics-grid">
          <div className="space-metric-card">
            <span className="metric-title">Worst-Case Space</span>
            <strong className="metric-value badge-red">{worstSpace}</strong>
            <span className="metric-desc">Overall memory upper bound</span>
          </div>
          <div className="space-metric-card">
            <span className="metric-title">Auxiliary Space</span>
            <strong className="metric-value badge-blue">{auxSpace}</strong>
            <span className="metric-desc">Extra memory allocated (excluding input)</span>
          </div>
          <div className="space-metric-card">
            <span className="metric-title">Input Space</span>
            <strong className="metric-value badge-purple">{inputSpace}</strong>
            <span className="metric-desc">Space occupied by parameters/arrays</span>
          </div>
        </div>

        {spaceDerivation.length > 0 && (
          <div className="space-derivation-box">
            <h5 className="derivation-sub-heading">Memory Derivation Steps:</h5>
            <ol className="derivation-steps-list">
              {spaceDerivation.map((step, idx) => (
                <li key={idx} className="derivation-step-item">
                  <span className="step-number">{idx + 1}.</span>
                  <code className="step-text">{step}</code>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>

      {/* 4. Optimised Complexity Comparison */}
      {(optimized_time_complexity || optimized_space_complexity) && (
        <div className="card result-card">
          <h3 className="card-title">Original vs. Optimised Asymptotic Comparison</h3>
          <p className="card-subtitle">
            Algorithmic gains achieved through data structure and control flow improvements.
          </p>

          <div className="table-responsive">
            <table className="comparison-table">
              <thead>
                <tr>
                  <th>Dimension</th>
                  <th>Original</th>
                  <th>Optimised</th>
                  <th>Change</th>
                </tr>
              </thead>
              <tbody>
                {(() => {
                  // Helper: return "A -> B" if changed, "No change" if same
                  const changeLabel = (orig, opt) => {
                    if (!opt || opt === orig) return <span className="badge-same">No change</span>;
                    return <span className="badge-better">🚀 {orig} → {opt}</span>;
                  };

                  const optBest  = optimized_time_complexity?.best  || optimized_time_complexity?.notation || worstTime;
                  const optAvg   = optimized_time_complexity?.average || optimized_time_complexity?.notation || worstTime;
                  const optWorst = optimized_time_complexity?.worst || optimized_time_complexity?.notation || worstTime;
                  const optSpace = optimized_space_complexity?.worst || optimized_space_complexity?.notation || worstSpace;

                  return (
                    <>
                      <tr>
                        <td>Best Case Time</td>
                        <td><code>{bestTime}</code></td>
                        <td><code>{optBest}</code></td>
                        <td>{changeLabel(bestTime, optBest)}</td>
                      </tr>
                      <tr>
                        <td>Average Case Time</td>
                        <td><code>{avgTime}</code></td>
                        <td><code>{optAvg}</code></td>
                        <td>{changeLabel(avgTime, optAvg)}</td>
                      </tr>
                      <tr>
                        <td>Worst Case Time</td>
                        <td><strong className="text-danger">{worstTime}</strong></td>
                        <td><strong className="text-success">{optWorst}</strong></td>
                        <td>{changeLabel(worstTime, optWorst)}</td>
                      </tr>
                      <tr>
                        <td>Worst Case Space</td>
                        <td><code>{worstSpace}</code></td>
                        <td><code>{optSpace}</code></td>
                        <td>{changeLabel(worstSpace, optSpace)}</td>
                      </tr>
                    </>
                  );
                })()}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. Inefficiencies & Optimisation Explanation */}
      <div className="card-two-col">
        {/* Inefficient Logic */}
        <div className="card sub-card">
          <h4 className="sub-card-title text-warning">
            ⚠️ Identified Inefficiencies
          </h4>
          {inefficiencies.length > 0 ? (
            <ul className="explanation-list">
              {inefficiencies.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          ) : (
            <p className="text-muted">No major algorithmic bottlenecks found.</p>
          )}
        </div>

        {/* Optimisation Explanation */}
        <div className="card sub-card">
          <h4 className="sub-card-title text-success">
            💡 Optimisation Improvements
          </h4>
          {optimization_explanation.length > 0 ? (
            <ul className="explanation-list">
              {optimization_explanation.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          ) : (
            <p className="text-muted">
              {already_optimal
                ? 'The implementation is optimal for general input cases.'
                : 'No specific optimisation steps reported.'}
            </p>
          )}
        </div>
      </div>

      {/* 6. Assumptions & Context */}
      {assumptions.length > 0 && (
        <div className="card sub-card assumptions-card">
          <h4 className="sub-card-title">📌 Assumptions &amp; Context</h4>
          <ul className="explanation-list">
            {assumptions.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {/* 7. Side-by-Side Code Comparison */}
      {optimized_code && (
        <CodeComparison
          originalCode={originalCode}
          optimizedCode={optimized_code}
          originalComplexity={worstTime}
          optimizedComplexity={optimized_time_complexity?.worst || optimized_time_complexity?.notation}
        />
      )}

      {/* 8. AI Disclaimer */}
      <div className="disclaimer-banner">
        <span className="disclaimer-icon">ℹ️</span>
        <p className="disclaimer-text">
          {disclaimer ||
            'AI-generated complexity analysis may be an estimate and should be verified, especially for non-trivial or highly recursive code.'}
        </p>
      </div>
    </div>
  );
}

export default ResultView;
