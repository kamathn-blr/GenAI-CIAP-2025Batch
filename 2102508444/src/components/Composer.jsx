import React from 'react';

const LANGUAGES = [
  { id: 'python', label: 'Python' },
  { id: 'javascript', label: 'JavaScript' },
  { id: 'typescript', label: 'TypeScript' },
  { id: 'java', label: 'Java' },
  { id: 'cpp', label: 'C++' },
  { id: 'c', label: 'C' },
  { id: 'sql', label: 'SQL' },
  { id: 'go', label: 'Go' },
];

const EXAMPLE_PROMPTS = [
  {
    language: 'python',
    label: 'FastAPI auth with JWT & bcrypt',
    prompt: 'Build a secure FastAPI endpoint for user login that verifies password hash with bcrypt and returns a signed JWT access token.',
  },
  {
    language: 'javascript',
    label: 'Express rate-limiter middleware',
    prompt: 'Write an in-memory sliding window rate limiter middleware in Express.js that restricts clients to 10 requests per minute with Retry-After header.',
  },
  {
    language: 'python',
    label: 'Web scraper with retry & BeautifulSoup',
    prompt: 'Write a Python script that scrapes headlines from a news webpage with exponential backoff retries using requests and BeautifulSoup.',
  },
  {
    language: 'sql',
    label: 'Monthly recurring revenue (MRR) query',
    prompt: 'Write an SQL query to calculate Monthly Recurring Revenue (MRR), customer churn count, and average revenue per user (ARPU) grouped by calendar month.',
  },
  {
    language: 'go',
    label: 'Concurrent worker pool with channels',
    prompt: 'Write a thread-safe concurrent worker pool in Go that processes incoming image resize jobs using goroutines, channels, and a sync.WaitGroup.',
  },
];

export default function Composer({
  prompt,
  setPrompt,
  language,
  setLanguage,
  onGenerate,
  isLoading,
}) {
  const charCount = prompt.length;
  const isTooShort = charCount > 0 && charCount < 5;
  const isTooLong = charCount > 2000;
  const isValidLength = charCount >= 5 && charCount <= 2000;

  const handleKeyDown = (e) => {
    // Ctrl+Enter or Cmd+Enter submits
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      if (isValidLength && !isLoading) {
        onGenerate();
      }
    }
  };

  const handleApplyChip = (chip) => {
    setPrompt(chip.prompt);
    setLanguage(chip.language);
  };

  return (
    <div className="composer-card reveal-on-load">
      {/* Prompt Textarea */}
      <div className="prompt-box-wrapper">
        <div className="composer-section-title">Describe Your Code</div>
        <div className="prompt-textarea-container">
          <textarea
            className="prompt-textarea"
            placeholder="e.g. Build an async rate limiter with a sliding window, or parse a CSV file and upload rows to Postgres in batches..."
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isLoading}
            rows={7}
            aria-label="Code generation prompt"
          />
        </div>

        <div className="prompt-footer">
          <div className="shortcut-hint">
            Press <kbd className="shortcut-kbd">Ctrl</kbd> + <kbd className="shortcut-kbd">Enter</kbd> to generate
          </div>
          <div
            className={`char-counter ${
              isTooLong ? 'error' : isTooShort ? 'warning' : 'valid'
            }`}
          >
            {charCount} / 2000
          </div>
        </div>
      </div>

      {/* Target Language Pills */}
      <div className="language-selector-wrapper">
        <div className="composer-section-title">Select Language</div>
        <div className="language-pills-container" role="radiogroup" aria-label="Select target language">
          {LANGUAGES.map((lang) => {
            const isSelected = language === lang.id;
            return (
              <button
                key={lang.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                className={`language-pill ${isSelected ? 'active' : ''}`}
                onClick={() => setLanguage(lang.id)}
                disabled={isLoading}
              >
                <span>{lang.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Example Prompt Chips */}
      <div className="chips-wrapper">
        <div className="composer-section-title">Or Try An Example</div>
        <div className="chips-container">
          {EXAMPLE_PROMPTS.map((chip, idx) => (
            <button
              key={idx}
              type="button"
              className="prompt-chip"
              onClick={() => handleApplyChip(chip)}
              disabled={isLoading}
            >
              <span className="prompt-chip-icon">💡</span>
              <span>{chip.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Generate Action Button */}
      <button
        type="button"
        className={`generate-button ${isLoading ? 'loading' : ''}`}
        onClick={onGenerate}
        disabled={isLoading || !isValidLength}
        aria-busy={isLoading}
      >
        {isLoading ? (
          <>
            <span className="spinner" />
            <span>Generating code...</span>
          </>
        ) : (
          <>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
            </svg>
            <span>Generate code</span>
          </>
        )}
      </button>
    </div>
  );
}
