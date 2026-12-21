import React, { useState } from 'react';

const QUICK_UPDATE_CHIPS = [
  { label: '🛡️ Add Error Handling', prompt: 'Add comprehensive error handling, input validation, and graceful exception handling.' },
  { label: '⚡ Optimize Performance', prompt: 'Optimize the code for higher execution speed and reduced memory usage.' },
  { label: '📝 Add Types & Docs', prompt: 'Add detailed docstrings, inline comments, and strict type annotations.' },
  { label: '🔄 Make Asynchronous', prompt: 'Refactor this code to use async/await and non-blocking I/O operations.' },
  { label: '🧪 Add Unit Tests', prompt: 'Add a suite of unit tests with assertions covering typical cases and edge cases.' },
];

export default function UpdateComposer({
  onUpdate,
  isUpdating,
  hasAvailableCode,
}) {
  const [updatePrompt, setUpdatePrompt] = useState('');

  if (!hasAvailableCode) {
    return null;
  }

  const trimmed = updatePrompt.trim();
  const isValid = trimmed.length >= 3 && trimmed.length <= 2000;

  const handleSubmit = (e) => {
    if (e) e.preventDefault();
    if (!isValid || isUpdating) return;
    onUpdate(trimmed);
  };

  const handleKeyDown = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleApplyChip = (chipPrompt) => {
    setUpdatePrompt(chipPrompt);
  };

  return (
    <div className="update-composer-card reveal-on-load">
      <div className="update-composer-header">
        <div className="update-composer-title">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
          </svg>
          <span>Update & Refine Available Code</span>
        </div>
        <span className="update-active-pill">Code Available</span>
      </div>

      <p className="update-composer-subtitle">
        Give instructions below to update, extend, or refactor the code generated above.
      </p>

      {/* Quick Update Chips */}
      <div className="update-chips-row">
        {QUICK_UPDATE_CHIPS.map((chip, idx) => (
          <button
            key={idx}
            type="button"
            className="update-chip-btn"
            onClick={() => handleApplyChip(chip.prompt)}
            disabled={isUpdating}
          >
            {chip.label}
          </button>
        ))}
      </div>

      {/* Input Textarea */}
      <div className="update-input-wrapper">
        <textarea
          className="update-textarea"
          placeholder="e.g. Add logging, convert to a class, or add support for retrying failed network requests with exponential backoff..."
          value={updatePrompt}
          onChange={(e) => setUpdatePrompt(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={isUpdating}
          rows={3}
          aria-label="Code update prompt"
        />

        <div className="update-footer">
          <div className="update-shortcut-hint">
            Press <kbd className="shortcut-kbd">Ctrl</kbd> + <kbd className="shortcut-kbd">Enter</kbd> to update
          </div>

          <div className="update-actions-right">
            <span className="update-char-count">{updatePrompt.length} / 2000</span>
            <button
              type="button"
              className={`update-submit-btn ${isUpdating ? 'loading' : ''}`}
              onClick={handleSubmit}
              disabled={!isValid || isUpdating}
            >
              {isUpdating ? (
                <>
                  <span className="spinner-sm" />
                  <span>Updating...</span>
                </>
              ) : (
                <>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="23 4 23 10 17 10" />
                    <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
                  </svg>
                  <span>Apply update</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
