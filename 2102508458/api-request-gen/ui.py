"""HTML, CSS, and JavaScript single-file frontend for API Request Generator."""

HTML_CONTENT = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>API Request Generator | Plain English to Production API Requests</title>
  <meta name="description" content="Convert plain English into structured API requests with ready-to-run cURL, fetch, and Python snippets, plus live request execution and inspection.">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg-page: #f8fafc;
      --bg-card: #ffffff;
      --border-color: #e2e8f0;
      --border-subtle: #edf2f7;
      --shadow-sm: 0 1px 3px rgba(15, 23, 42, 0.06);
      --shadow-md: 0 4px 6px -1px rgba(15, 23, 42, 0.07), 0 2px 4px -2px rgba(15, 23, 42, 0.05);
      --radius: 14px;
      --radius-sm: 8px;
      --text-primary: #0f172a;
      --text-secondary: #64748b;
      --text-muted: #94a3b8;
      --accent: #4f46e5;
      --accent-hover: #4338ca;
      --accent-light: #eef2ff;
      --accent-border: #c7d2fe;
      --success: #16a34a;
      --error: #dc2626;
      --warning: #d97706;
      --warning-bg: #fefce8;
      --warning-border: #fef08a;
      --warning-text: #854d0e;
      --code-bg: #f1f5f9;
      --code-text: #0f172a;
      --transition: 0.15s ease;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background-color: var(--bg-page);
      color: var(--text-primary);
      line-height: 1.6;
      -webkit-font-smoothing: antialiased;
      padding: 40px 20px 80px;
    }

    .container {
      max-width: 880px;
      margin: 0 auto;
    }

    /* Focus rings */
    *:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }

    /* Header */
    header {
      margin-bottom: 32px;
      text-align: left;
    }

    .brand-badge {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      font-weight: 600;
      letter-spacing: 0.02em;
      text-transform: uppercase;
      color: var(--accent);
      background-color: var(--accent-light);
      border: 1px solid var(--accent-border);
      padding: 4px 12px;
      border-radius: 9999px;
      margin-bottom: 16px;
    }

    .brand-badge svg {
      width: 14px;
      height: 14px;
      fill: currentColor;
    }

    h1 {
      font-size: 2.25rem;
      font-weight: 700;
      letter-spacing: -0.03em;
      color: var(--text-primary);
      line-height: 1.25;
      margin-bottom: 8px;
    }

    .tagline {
      font-size: 1.1rem;
      color: var(--text-secondary);
      font-weight: 400;
    }

    /* Informational Card */
    .info-card {
      background-color: #f5f7ff;
      border: 1px solid #dbeafe;
      border-radius: var(--radius);
      padding: 20px 24px;
      margin-bottom: 28px;
      box-shadow: var(--shadow-sm);
    }

    .info-card h2 {
      font-size: 0.95rem;
      font-weight: 600;
      color: #1e40af;
      margin-bottom: 6px;
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .info-card p {
      font-size: 0.925rem;
      color: #334155;
      line-height: 1.55;
    }

    /* Cards */
    .card {
      background: var(--bg-card);
      border: 1px solid var(--border-color);
      border-radius: var(--radius);
      box-shadow: var(--shadow-sm);
      padding: 28px;
      margin-bottom: 24px;
    }

    /* Form elements */
    .form-group {
      margin-bottom: 20px;
    }

    label {
      display: block;
      font-size: 0.925rem;
      font-weight: 600;
      color: var(--text-primary);
      margin-bottom: 8px;
    }

    .textarea-wrapper {
      position: relative;
    }

    textarea, input[type="text"], select {
      width: 100%;
      padding: 12px 14px;
      font-family: inherit;
      font-size: 0.95rem;
      color: var(--text-primary);
      background: #ffffff;
      border: 1px solid var(--border-color);
      border-radius: var(--radius-sm);
      line-height: 1.5;
      transition: border-color var(--transition), box-shadow var(--transition);
    }

    textarea:focus, input[type="text"]:focus, select:focus {
      outline: none;
      border-color: var(--accent);
      box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.12);
    }

    textarea {
      min-height: 110px;
      resize: vertical;
    }

    .textarea-meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 6px;
      font-size: 0.8rem;
      color: var(--text-secondary);
    }

    /* Chips */
    .chips-section {
      margin-bottom: 20px;
    }

    .chips-label {
      font-size: 0.825rem;
      font-weight: 600;
      color: var(--text-secondary);
      text-transform: uppercase;
      letter-spacing: 0.04em;
      margin-bottom: 8px;
      display: block;
    }

    .chips-container {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .chip {
      background: #f1f5f9;
      border: 1px solid var(--border-color);
      border-radius: 9999px;
      padding: 6px 14px;
      font-size: 0.85rem;
      font-weight: 500;
      color: var(--text-primary);
      cursor: pointer;
      transition: all var(--transition);
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .chip:hover {
      background: var(--accent-light);
      border-color: var(--accent-border);
      color: var(--accent);
      transform: translateY(-1px);
    }

    /* Buttons */
    .btn-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }

    .btn-primary {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      background-color: var(--accent);
      color: #ffffff;
      font-family: inherit;
      font-size: 0.95rem;
      font-weight: 600;
      padding: 10px 22px;
      border: 1px solid transparent;
      border-radius: var(--radius-sm);
      cursor: pointer;
      transition: background-color var(--transition), transform var(--transition);
      box-shadow: 0 1px 2px rgba(79, 70, 229, 0.2);
    }

    .btn-primary:hover:not(:disabled) {
      background-color: var(--accent-hover);
    }

    .btn-primary:disabled {
      opacity: 0.65;
      cursor: not-allowed;
    }

    .btn-secondary {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: #ffffff;
      border: 1px solid var(--border-color);
      border-radius: var(--radius-sm);
      padding: 7px 14px;
      font-size: 0.85rem;
      font-weight: 500;
      color: var(--text-primary);
      cursor: pointer;
      transition: all var(--transition);
    }

    .btn-secondary:hover {
      background: #f8fafc;
      border-color: #cbd5e1;
    }

    .shortcut-hint {
      font-size: 0.8rem;
      color: var(--text-muted);
    }

    /* Spinner */
    .spinner {
      width: 16px;
      height: 16px;
      border: 2px solid rgba(255, 255, 255, 0.3);
      border-top-color: #ffffff;
      border-radius: 50%;
      animation: spin 0.7s linear infinite;
      display: none;
    }

    .btn-primary.loading .spinner {
      display: block;
    }

    .btn-primary.loading .btn-text {
      opacity: 0.8;
    }

    @keyframes spin {
      to { transform: rotate(360deg); }
    }

    /* Error and Warning Banners */
    .error-banner {
      background-color: #fef2f2;
      border: 1px solid #fecaca;
      border-radius: var(--radius-sm);
      padding: 14px 18px;
      color: #991b1b;
      font-size: 0.925rem;
      display: none;
      margin-bottom: 24px;
      align-items: flex-start;
      gap: 10px;
    }

    .error-banner svg {
      width: 18px;
      height: 18px;
      flex-shrink: 0;
      fill: currentColor;
      margin-top: 2px;
    }

    .warning-banner {
      background-color: var(--warning-bg);
      border: 1px solid var(--warning-border);
      border-radius: var(--radius-sm);
      padding: 12px 16px;
      color: var(--warning-text);
      font-size: 0.875rem;
      margin-bottom: 18px;
      display: none;
      align-items: center;
      gap: 10px;
    }

    .warning-banner svg {
      width: 16px;
      height: 16px;
      flex-shrink: 0;
      fill: currentColor;
    }

    /* Result Section */
    .result-section {
      display: none;
      animation: fadeIn 0.3s ease-out forwards;
    }

    @keyframes fadeIn {
      from { opacity: 0; transform: translateY(8px); }
      to { opacity: 1; transform: translateY(0); }
    }

    .result-header {
      display: flex;
      flex-direction: column;
      gap: 12px;
      margin-bottom: 20px;
    }

    .url-bar-container {
      display: flex;
      align-items: center;
      gap: 10px;
      background: var(--code-bg);
      border: 1px solid var(--border-color);
      border-radius: var(--radius-sm);
      padding: 10px 14px;
    }

    .method-badge {
      display: inline-block;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.8rem;
      font-weight: 700;
      padding: 4px 10px;
      border-radius: 6px;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      flex-shrink: 0;
    }

    .badge-get { background: #dcfce7; color: #15803d; border: 1px solid #bbf7d0; }
    .badge-post { background: #e0e7ff; color: #4338ca; border: 1px solid #c7d2fe; }
    .badge-put { background: #fef3c7; color: #b45309; border: 1px solid #fde68a; }
    .badge-patch { background: #f3e8ff; color: #7e22ce; border: 1px solid #e9d5ff; }
    .badge-delete { background: #fee2e2; color: #b91c1c; border: 1px solid #fecaca; }
    .badge-head { background: #e2e8f0; color: #334155; border: 1px solid #cbd5e1; }

    .url-text {
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.9rem;
      color: var(--code-text);
      word-break: break-all;
      flex-grow: 1;
    }

    .btn-copy {
      background: #ffffff;
      border: 1px solid var(--border-color);
      border-radius: 6px;
      padding: 6px 12px;
      font-size: 0.8rem;
      font-weight: 500;
      color: var(--text-secondary);
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: all var(--transition);
      flex-shrink: 0;
    }

    .btn-copy:hover {
      background: #f8fafc;
      color: var(--text-primary);
      border-color: #cbd5e1;
    }

    .explanation-box {
      font-size: 0.95rem;
      color: #334155;
      line-height: 1.5;
      background: #fafafa;
      border-left: 3px solid var(--accent);
      padding: 10px 14px;
      border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
    }

    .section-title {
      font-size: 0.9rem;
      font-weight: 600;
      color: var(--text-secondary);
      text-transform: uppercase;
      letter-spacing: 0.04em;
      margin: 24px 0 10px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    /* Key-Value Tables */
    .table-responsive {
      width: 100%;
      overflow-x: auto;
      border: 1px solid var(--border-color);
      border-radius: var(--radius-sm);
      background: #ffffff;
    }

    .kv-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.875rem;
    }

    .kv-table th {
      background: #f8fafc;
      text-align: left;
      padding: 8px 14px;
      font-weight: 600;
      color: var(--text-secondary);
      border-bottom: 1px solid var(--border-color);
      font-size: 0.8rem;
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }

    .kv-table td {
      padding: 8px 14px;
      border-bottom: 1px solid var(--border-subtle);
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.85rem;
      vertical-align: top;
      word-break: break-all;
    }

    .kv-table tr:last-child td {
      border-bottom: none;
    }

    .kv-table td.key-col {
      color: #0369a1;
      width: 35%;
      font-weight: 500;
    }

    .kv-table td.val-col {
      color: var(--text-primary);
    }

    .empty-note {
      font-size: 0.85rem;
      color: var(--text-muted);
      font-style: italic;
      padding: 6px 0;
    }

    /* Code Blocks */
    .code-block-wrapper {
      position: relative;
      background: var(--code-bg);
      border: 1px solid var(--border-color);
      border-radius: var(--radius-sm);
      overflow: hidden;
    }

    .code-block-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 8px 14px;
      background: #e2e8f0;
      border-bottom: 1px solid var(--border-color);
      font-size: 0.8rem;
      font-weight: 600;
      color: var(--text-secondary);
    }

    pre.code-block {
      padding: 14px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.875rem;
      line-height: 1.5;
      color: var(--code-text);
      overflow-x: auto;
      white-space: pre-wrap;
      word-break: break-all;
    }

    /* Segmented Tabs */
    .tabs-nav {
      display: flex;
      gap: 4px;
      background: #e2e8f0;
      padding: 4px;
      border-radius: 8px;
      margin-bottom: 12px;
      width: fit-content;
      max-width: 100%;
      overflow-x: auto;
    }

    .tab-btn {
      background: transparent;
      border: none;
      padding: 6px 16px;
      font-family: inherit;
      font-size: 0.85rem;
      font-weight: 500;
      color: var(--text-secondary);
      border-radius: 6px;
      cursor: pointer;
      transition: all var(--transition);
      white-space: nowrap;
    }

    .tab-btn.active {
      background: #ffffff;
      color: var(--text-primary);
      font-weight: 600;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
    }

    .tab-content {
      display: none;
    }

    .tab-content.active {
      display: block;
    }

    /* Postman-Style Request Builder */
    .builder-card {
      margin-top: 32px;
      border: 1px solid var(--border-color);
      background: #ffffff;
      border-radius: var(--radius);
      padding: 24px;
      box-shadow: var(--shadow-sm);
    }

    .builder-title {
      font-size: 1.05rem;
      font-weight: 700;
      color: var(--text-primary);
      margin-bottom: 4px;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .builder-subtitle {
      font-size: 0.875rem;
      color: var(--text-secondary);
      margin-bottom: 20px;
    }

    .builder-url-row {
      display: flex;
      gap: 10px;
      margin-bottom: 16px;
    }

    .builder-method-select {
      width: 120px;
      font-family: 'JetBrains Mono', monospace;
      font-weight: 700;
      flex-shrink: 0;
    }

    .builder-url-input {
      flex: 1;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.9rem;
    }

    .headers-builder-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-bottom: 12px;
    }

    .header-row {
      display: flex;
      gap: 8px;
      align-items: center;
    }

    .header-row input {
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.85rem;
      padding: 8px 12px;
    }

    .header-row .header-key {
      width: 35%;
      flex-shrink: 0;
    }

    .header-row .header-val {
      flex: 1;
    }

    .btn-remove-header {
      background: transparent;
      border: 1px solid var(--border-color);
      border-radius: 6px;
      color: var(--text-secondary);
      width: 34px;
      height: 38px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      font-size: 14px;
      transition: all var(--transition);
      flex-shrink: 0;
    }

    .btn-remove-header:hover {
      background: #fee2e2;
      color: #b91c1c;
      border-color: #fecaca;
    }

    .builder-body-area {
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.875rem;
      min-height: 100px;
    }

    .builder-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 20px;
      flex-wrap: wrap;
      gap: 12px;
      padding-top: 16px;
      border-top: 1px solid var(--border-subtle);
    }

    .server-note {
      font-size: 0.8rem;
      color: var(--text-muted);
    }

    /* Response Panel */
    .response-panel {
      display: none;
      margin-top: 28px;
      background: #ffffff;
      border: 1px solid var(--border-color);
      border-radius: var(--radius);
      padding: 24px;
      box-shadow: var(--shadow-sm);
      animation: fadeIn 0.3s ease-out forwards;
    }

    .response-summary-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
      background: var(--code-bg);
      border: 1px solid var(--border-color);
      border-radius: var(--radius-sm);
      padding: 10px 16px;
      margin-bottom: 20px;
    }

    .status-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-family: 'JetBrains Mono', monospace;
      font-weight: 700;
      font-size: 0.85rem;
      padding: 4px 10px;
      border-radius: 6px;
    }

    .status-2xx { background: #dcfce7; color: #15803d; border: 1px solid #bbf7d0; }
    .status-3xx { background: #fef3c7; color: #b45309; border: 1px solid #fde68a; }
    .status-4xx, .status-5xx { background: #fee2e2; color: #b91c1c; border: 1px solid #fecaca; }

    .response-metrics {
      display: flex;
      align-items: center;
      gap: 16px;
      font-size: 0.85rem;
      color: var(--text-secondary);
      font-family: 'JetBrains Mono', monospace;
    }

    .response-note-box {
      font-size: 0.875rem;
      color: #475569;
      background: #f8fafc;
      border: 1px dashed var(--border-color);
      padding: 10px 14px;
      border-radius: var(--radius-sm);
      margin-bottom: 12px;
    }

    .redirect-trail {
      font-size: 0.8rem;
      color: var(--text-secondary);
      margin-top: 6px;
      font-family: 'JetBrains Mono', monospace;
      word-break: break-all;
    }

    .truncated-pill {
      font-size: 0.75rem;
      background: #fff7ed;
      color: #c2410c;
      border: 1px solid #ffedd5;
      padding: 2px 8px;
      border-radius: 4px;
      font-weight: 600;
    }

    /* Footer developer card */
    footer {
      margin-top: 48px;
    }

    .dev-card {
      background: #ffffff;
      border: 1px solid var(--border-color);
      border-radius: var(--radius);
      padding: 24px;
      box-shadow: var(--shadow-sm);
    }

    .dev-card h3 {
      font-size: 1rem;
      font-weight: 600;
      color: var(--text-primary);
      margin-bottom: 8px;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .dev-card p {
      font-size: 0.875rem;
      color: var(--text-secondary);
      line-height: 1.5;
      margin-bottom: 14px;
    }

    .dev-badge-list {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 16px;
    }

    .dev-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.8rem;
      background: #f1f5f9;
      border: 1px solid var(--border-color);
      padding: 3px 10px;
      border-radius: 6px;
      color: #334155;
    }

    .dev-links {
      display: flex;
      gap: 16px;
      font-size: 0.875rem;
    }

    .dev-links a {
      color: var(--accent);
      text-decoration: none;
      font-weight: 500;
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }

    .dev-links a:hover {
      text-decoration: underline;
    }

    /* Responsive adjustments */
    @media (max-width: 640px) {
      body {
        padding: 24px 14px 60px;
      }
      h1 {
        font-size: 1.75rem;
      }
      .card, .builder-card, .response-panel {
        padding: 20px 16px;
      }
      .btn-row, .builder-footer {
        flex-direction: column;
        align-items: stretch;
      }
      .btn-primary {
        width: 100%;
      }
      .builder-url-row {
        flex-direction: column;
      }
      .builder-method-select {
        width: 100%;
      }
      .header-row {
        flex-direction: column;
        align-items: stretch;
      }
      .header-row .header-key, .header-row .header-val {
        width: 100%;
      }
      .url-bar-container {
        flex-direction: column;
        align-items: flex-start;
      }
      .btn-copy {
        align-self: flex-end;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      *, ::before, ::after {
        animation-duration: 0.01ms !important;
        animation-iteration-count: 1 !important;
        transition-duration: 0.01ms !important;
      }
    }
  </style>
</head>
<body>

<div class="container">
  <!-- Header -->
  <header>
    <div class="brand-badge">
      <svg viewBox="0 0 24 24"><path d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>
      Developer Utility
    </div>
    <h1>API Request Generator</h1>
    <p class="tagline">Convert natural language descriptions into precise, production-ready HTTP requests.</p>
  </header>

  <!-- What does this do? Info Card -->
  <div class="info-card">
    <h2>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>
      What does this do?
    </h2>
    <p>
      Plain English in, structured request out, ready-to-run snippets, plus the ability to send the request right here and inspect the full request and response headers.
    </p>
  </div>

  <!-- Interactive Generator Card -->
  <main class="card">
    <form id="generator-form" onsubmit="event.preventDefault(); handleGenerate();">
      <div class="form-group">
        <label for="prompt-input">Describe your API request</label>
        <div class="textarea-wrapper">
          <textarea
            id="prompt-input"
            placeholder="e.g. Get the current weather for Bengaluru from OpenWeatherMap"
            maxlength="500"
            rows="3"
            required
            aria-describedby="char-count"
          ></textarea>
        </div>
        <div class="textarea-meta">
          <span>Minimum 3 characters, maximum 500 characters</span>
          <span id="char-count">0 / 500</span>
        </div>
      </div>

      <!-- Example Prompt Chips -->
      <div class="chips-section">
        <span class="chips-label">Try an example</span>
        <div class="chips-container">
          <button type="button" class="chip" onclick="fillPrompt('Get the current weather for Bengaluru from OpenWeatherMap')">
            🌤 Weather from OpenWeatherMap
          </button>
          <button type="button" class="chip" onclick="fillPrompt('Create a new issue in a GitHub repository with title and labels')">
            🐙 Create a GitHub issue
          </button>
          <button type="button" class="chip" onclick="fillPrompt('Get current Bitcoin and Ethereum prices in USD from CoinGecko')">
            🪙 Bitcoin price from CoinGecko
          </button>
        </div>
      </div>

      <!-- Generate Action Row -->
      <div class="btn-row">
        <span class="shortcut-hint">Press <strong>Cmd / Ctrl + Enter</strong> to generate</span>
        <button type="submit" id="generate-btn" class="btn-primary">
          <div class="spinner" aria-hidden="true"></div>
          <span class="btn-text">Generate Request</span>
        </button>
      </div>
    </form>
  </main>

  <!-- Inline Error Banner -->
  <div id="error-banner" class="error-banner" role="alert">
    <svg viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/></svg>
    <div id="error-message"></div>
  </div>

  <!-- Result Container -->
  <div id="result-area" class="card result-section" aria-live="polite">
    <div class="result-header">
      <div class="url-bar-container">
        <span id="res-method" class="method-badge">GET</span>
        <span id="res-url" class="url-text"></span>
        <button type="button" class="btn-copy" onclick="copyFullUrl(this)">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
          <span class="copy-label">Copy URL</span>
        </button>
      </div>
      <div id="res-explanation" class="explanation-box"></div>
    </div>

    <!-- Headers Section -->
    <div class="section-title">Request Headers</div>
    <div id="headers-wrapper"></div>

    <!-- Query Params Section -->
    <div class="section-title">Query Parameters</div>
    <div id="query-wrapper"></div>

    <!-- Body Section (Conditional) -->
    <div id="body-section" style="display: none;">
      <div class="section-title">
        <span>Request Body (JSON)</span>
        <button type="button" class="btn-copy" onclick="copyCode('res-body-code', this)">
          <span class="copy-label">Copy Body</span>
        </button>
      </div>
      <div class="code-block-wrapper">
        <pre id="res-body-code" class="code-block"></pre>
      </div>
    </div>

    <!-- Code Snippets Section -->
    <div class="section-title" style="margin-top: 32px;">Ready-to-run Code Snippets</div>
    <div class="tabs-nav" role="tablist">
      <button type="button" role="tab" id="tab-curl" class="tab-btn active" aria-selected="true" onclick="selectTab('curl')">cURL</button>
      <button type="button" role="tab" id="tab-fetch" class="tab-btn" aria-selected="false" onclick="selectTab('fetch')">JavaScript (fetch)</button>
      <button type="button" role="tab" id="tab-python" class="tab-btn" aria-selected="false" onclick="selectTab('python')">Python (requests)</button>
    </div>

    <!-- Snippet: cURL -->
    <div id="snippet-curl" class="tab-content active" role="tabpanel">
      <div class="code-block-wrapper">
        <div class="code-block-header">
          <span>cURL Command</span>
          <button type="button" class="btn-copy" onclick="copyCode('code-curl', this)">
            <span class="copy-label">Copy Snippet</span>
          </button>
        </div>
        <pre id="code-curl" class="code-block"></pre>
      </div>
    </div>

    <!-- Snippet: fetch -->
    <div id="snippet-fetch" class="tab-content" role="tabpanel">
      <div class="code-block-wrapper">
        <div class="code-block-header">
          <span>JavaScript (Fetch API)</span>
          <button type="button" class="btn-copy" onclick="copyCode('code-fetch', this)">
            <span class="copy-label">Copy Snippet</span>
          </button>
        </div>
        <pre id="code-fetch" class="code-block"></pre>
      </div>
    </div>

    <!-- Snippet: Python -->
    <div id="snippet-python" class="tab-content" role="tabpanel">
      <div class="code-block-wrapper">
        <div class="code-block-header">
          <span>Python (requests)</span>
          <button type="button" class="btn-copy" onclick="copyCode('code-python', this)">
            <span class="copy-label">Copy Snippet</span>
          </button>
        </div>
        <pre id="code-python" class="code-block"></pre>
      </div>
    </div>

    <!-- Postman-style Request Builder -->
    <div class="builder-card" id="request-builder-card">
      <div class="builder-title">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg>
        Send Request (Live Runner)
      </div>
      <p class="builder-subtitle">Modify parameters, replace credentials, and execute the request through our server to inspect real headers and response data.</p>

      <!-- Yellow Placeholder Warning Banner -->
      <div id="builder-placeholder-notice" class="warning-banner" role="alert">
        <svg viewBox="0 0 24 24"><path d="M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z"/></svg>
        <span>This request still has placeholders. Replace them with your own values before sending.</span>
      </div>

      <!-- Builder Error Banner -->
      <div id="send-error-banner" class="error-banner" role="alert">
        <svg viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/></svg>
        <div id="send-error-message"></div>
      </div>

      <!-- Method + URL Input Row -->
      <div class="form-group">
        <label for="builder-url">Endpoint URL</label>
        <div class="builder-url-row">
          <label for="builder-method" class="sr-only" style="display:none">HTTP Method</label>
          <select id="builder-method" class="builder-method-select" onchange="checkPlaceholders()">
            <option value="GET">GET</option>
            <option value="POST">POST</option>
            <option value="PUT">PUT</option>
            <option value="PATCH">PATCH</option>
            <option value="DELETE">DELETE</option>
            <option value="HEAD">HEAD</option>
          </select>
          <input type="text" id="builder-url" class="builder-url-input" placeholder="https://api.example.com/v1/..." oninput="checkPlaceholders()">
        </div>
      </div>

      <!-- Headers Builder Section -->
      <div class="form-group">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
          <label style="margin-bottom: 0;">Headers</label>
          <button type="button" class="btn-secondary" onclick="addHeaderRow('', '')">+ Add Header</button>
        </div>
        <div id="builder-headers-list" class="headers-builder-list"></div>
      </div>

      <!-- Body Section -->
      <div class="form-group">
        <label for="builder-body">Request Body</label>
        <textarea id="builder-body" class="builder-body-area" placeholder="Raw JSON or text payload (optional)" rows="4" oninput="checkPlaceholders()"></textarea>
      </div>

      <!-- Builder Footer -->
      <div class="builder-footer">
        <span class="server-note">Requests are sent through our server and nothing is stored.</span>
        <div style="display: flex; align-items: center; gap: 12px;">
          <span class="shortcut-hint">Press <strong>Cmd / Ctrl + Enter</strong> to send</span>
          <button type="button" id="send-btn" class="btn-primary" onclick="handleSendRequest()">
            <div class="spinner" aria-hidden="true"></div>
            <span class="btn-text">Send Request</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Live Execution Response Panel -->
    <div id="send-response-panel" class="response-panel" aria-live="polite">
      <div class="section-title" style="margin-top: 0; margin-bottom: 14px;">Response Details</div>

      <!-- Summary Bar -->
      <div class="response-summary-bar">
        <div style="display: flex; align-items: center; gap: 10px;">
          <span id="resp-status-badge" class="status-badge status-2xx">200 OK</span>
          <span id="resp-truncated-tag" class="truncated-pill" style="display: none;">Response truncated at 1 MB</span>
        </div>
        <div class="response-metrics">
          <span>Time: <strong id="resp-time">0 ms</strong></span>
          <span>Size: <strong id="resp-size">0 B</strong></span>
        </div>
      </div>

      <!-- Redirects trail (if any) -->
      <div id="resp-redirects-box" class="redirect-trail" style="display: none;"></div>

      <!-- Binary Note Box (if applicable) -->
      <div id="resp-note-box" class="response-note-box" style="display: none;"></div>

      <!-- Response Tabs -->
      <div class="tabs-nav" role="tablist">
        <button type="button" role="tab" id="resptab-body" class="tab-btn active" aria-selected="true" onclick="selectResponseTab('body')">Body</button>
        <button type="button" role="tab" id="resptab-resheaders" class="tab-btn" aria-selected="false" onclick="selectResponseTab('resheaders')">Response Headers</button>
        <button type="button" role="tab" id="resptab-reqheaders" class="tab-btn" aria-selected="false" onclick="selectResponseTab('reqheaders')">Request Headers</button>
      </div>

      <!-- Tab: Response Body -->
      <div id="resppanel-body" class="tab-content active" role="tabpanel">
        <div class="code-block-wrapper">
          <div class="code-block-header">
            <span id="body-format-label">Response Body</span>
            <button type="button" class="btn-copy" onclick="copyCode('resp-body-content', this)">
              <span class="copy-label">Copy Body</span>
            </button>
          </div>
          <pre id="resp-body-content" class="code-block"></pre>
        </div>
      </div>

      <!-- Tab: Response Headers -->
      <div id="resppanel-resheaders" class="tab-content" role="tabpanel">
        <div class="table-responsive">
          <table class="kv-table" id="resp-headers-table">
            <thead>
              <tr>
                <th>Header Name</th>
                <th>Value</th>
              </tr>
            </thead>
            <tbody id="resp-headers-tbody"></tbody>
          </table>
        </div>
      </div>

      <!-- Tab: Request Headers (Actually Sent) -->
      <div id="resppanel-reqheaders" class="tab-content" role="tabpanel">
        <div class="table-responsive">
          <table class="kv-table" id="req-headers-table">
            <thead>
              <tr>
                <th>Header Name</th>
                <th>Value</th>
              </tr>
            </thead>
            <tbody id="req-headers-tbody"></tbody>
          </table>
        </div>
      </div>
    </div>
  </div>

  <!-- Footer Developer Card -->
  <footer>
    <div class="dev-card">
      <h3>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>
        For Developers & API Consumers
      </h3>
      <p>
        Integrate request generation and live execution into your pipelines. Use <code>POST /api/v1/generate</code> for authenticated generation with signed webhooks, or <code>POST /api/send</code> to test endpoints directly. The proxy enforces strict SSRF controls (blocking private and loopback addresses) and rate limits to safeguard infrastructure.
      </p>
      <div class="dev-badge-list">
        <span class="dev-badge">POST /api/v1/generate</span>
        <span class="dev-badge">POST /api/send</span>
        <span class="dev-badge">X-API-Key Header</span>
        <span class="dev-badge">SSRF Protection</span>
        <span class="dev-badge">Signed Webhooks</span>
      </div>
      <div class="dev-links">
        <a href="/docs" target="_blank" rel="noopener">
          Interactive OpenAPI Docs (/docs) &rarr;
        </a>
        <a href="https://github.com/developerdevv/api-request-gen" target="_blank" rel="noopener">
          View README Specification &rarr;
        </a>
      </div>
    </div>
  </footer>
</div>

<script>
  let currentRequestData = null;
  let sendCountdownTimer = null;

  // Textarea character counter & shortcut listener
  const promptInput = document.getElementById('prompt-input');
  const charCount = document.getElementById('char-count');
  const generateBtn = document.getElementById('generate-btn');
  const sendBtn = document.getElementById('send-btn');

  promptInput.addEventListener('input', () => {
    charCount.textContent = `${promptInput.value.length} / 500`;
  });

  promptInput.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      handleGenerate();
    }
  });

  // Builder key listener for Cmd/Ctrl+Enter
  const builderCard = document.getElementById('request-builder-card');
  builderCard.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      handleSendRequest();
    }
  });

  function fillPrompt(text) {
    promptInput.value = text;
    charCount.textContent = `${text.length} / 500`;
    promptInput.focus();
  }

  function hideError() {
    const banner = document.getElementById('error-banner');
    banner.style.display = 'none';
    document.getElementById('error-message').textContent = '';
  }

  function showError(msg) {
    const banner = document.getElementById('error-banner');
    const msgEl = document.getElementById('error-message');
    msgEl.textContent = msg;
    banner.style.display = 'flex';
  }

  function hideSendError() {
    const banner = document.getElementById('send-error-banner');
    banner.style.display = 'none';
    document.getElementById('send-error-message').textContent = '';
  }

  function showSendError(msg) {
    const banner = document.getElementById('send-error-banner');
    const msgEl = document.getElementById('send-error-message');
    msgEl.textContent = msg;
    banner.style.display = 'flex';
  }

  async function handleGenerate() {
    const prompt = promptInput.value.trim();
    if (prompt.length < 3) {
      showError('Please enter at least 3 characters describing your API request.');
      return;
    }

    hideError();
    hideSendError();
    generateBtn.classList.add('loading');
    generateBtn.disabled = true;

    try {
      const response = await fetch('/try', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({ prompt: prompt })
      });

      if (response.status === 429) {
        showError('Too many requests, please try again in a minute.');
        return;
      }

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        showError(errData.detail || 'An unexpected error occurred while generating the request. Please try again.');
        return;
      }

      const data = await response.json();
      currentRequestData = data;
      renderResult(data);
      prefillBuilder(data);
    } catch (err) {
      showError('Network error connecting to the server. Please check your connection.');
    } finally {
      generateBtn.classList.remove('loading');
      generateBtn.disabled = false;
    }
  }

  // Construct full URL including query parameters safely
  function buildFullUrl(baseUrl, queryParams) {
    try {
      const url = new URL(baseUrl);
      if (Array.isArray(queryParams)) {
        queryParams.forEach(item => {
          if (item && item.key) {
            url.searchParams.append(item.key, item.value || '');
          }
        });
      }
      return url.toString();
    } catch (e) {
      if (Array.isArray(queryParams) && queryParams.length > 0) {
        const queryStr = queryParams.map(p => encodeURIComponent(p.key) + '=' + encodeURIComponent(p.value || '')).join('&');
        return baseUrl + (baseUrl.includes('?') ? '&' : '?') + queryStr;
      }
      return baseUrl;
    }
  }

  // Pure textContent / DOM rendering to guarantee zero XSS
  function renderResult(data) {
    const resultArea = document.getElementById('result-area');

    // Method badge
    const methodBadge = document.getElementById('res-method');
    methodBadge.textContent = data.method;
    methodBadge.className = 'method-badge badge-' + data.method.toLowerCase();

    // Full URL
    const fullUrl = buildFullUrl(data.url, data.query_params);
    document.getElementById('res-url').textContent = fullUrl;

    // Explanation
    document.getElementById('res-explanation').textContent = data.explanation || '';

    // Render Headers table safely
    const headersWrapper = document.getElementById('headers-wrapper');
    headersWrapper.replaceChildren();

    if (Array.isArray(data.headers) && data.headers.length > 0) {
      const tableWrap = document.createElement('div');
      tableWrap.className = 'table-responsive';
      const table = document.createElement('table');
      table.className = 'kv-table';
      
      const thead = document.createElement('thead');
      const headerRow = document.createElement('tr');
      const th1 = document.createElement('th');
      th1.textContent = 'Header Name';
      const th2 = document.createElement('th');
      th2.textContent = 'Value';
      headerRow.append(th1, th2);
      thead.appendChild(headerRow);
      table.appendChild(thead);

      const tbody = document.createElement('tbody');
      data.headers.forEach(h => {
        const row = document.createElement('tr');
        const tdKey = document.createElement('td');
        tdKey.className = 'key-col';
        tdKey.textContent = h.key;
        const tdVal = document.createElement('td');
        tdVal.className = 'val-col';
        tdVal.textContent = h.value;
        row.append(tdKey, tdVal);
        tbody.appendChild(row);
      });
      table.appendChild(tbody);
      tableWrap.appendChild(table);
      headersWrapper.appendChild(tableWrap);
    } else {
      const emptyP = document.createElement('p');
      emptyP.className = 'empty-note';
      emptyP.textContent = 'No custom headers required for this request.';
      headersWrapper.appendChild(emptyP);
    }

    // Render Query Parameters table safely
    const queryWrapper = document.getElementById('query-wrapper');
    queryWrapper.replaceChildren();

    if (Array.isArray(data.query_params) && data.query_params.length > 0) {
      const qWrap = document.createElement('div');
      qWrap.className = 'table-responsive';
      const qTable = document.createElement('table');
      qTable.className = 'kv-table';
      
      const qThead = document.createElement('thead');
      const qHeaderRow = document.createElement('tr');
      const qth1 = document.createElement('th');
      qth1.textContent = 'Parameter';
      const qth2 = document.createElement('th');
      qth2.textContent = 'Value';
      qHeaderRow.append(qth1, qth2);
      qThead.appendChild(qHeaderRow);
      qTable.appendChild(qThead);

      const qTbody = document.createElement('tbody');
      data.query_params.forEach(q => {
        const qRow = document.createElement('tr');
        const qKey = document.createElement('td');
        qKey.className = 'key-col';
        qKey.textContent = q.key;
        const qVal = document.createElement('td');
        qVal.className = 'val-col';
        qVal.textContent = q.value;
        qRow.append(qKey, qVal);
        qTbody.appendChild(qRow);
      });
      qTable.appendChild(qTbody);
      qWrap.appendChild(qTable);
      queryWrapper.appendChild(qWrap);
    } else {
      const qEmpty = document.createElement('p');
      qEmpty.className = 'empty-note';
      qEmpty.textContent = 'No query parameters specified.';
      queryWrapper.appendChild(qEmpty);
    }

    // Body block (if body is present)
    const bodySection = document.getElementById('body-section');
    const bodyCode = document.getElementById('res-body-code');
    if (data.body && data.body.trim()) {
      let formattedBody = data.body;
      try {
        const parsed = JSON.parse(data.body);
        formattedBody = JSON.stringify(parsed, null, 2);
      } catch (e) {}
      bodyCode.textContent = formattedBody;
      bodySection.style.display = 'block';
    } else {
      bodyCode.textContent = '';
      bodySection.style.display = 'none';
    }

    // Generate snippets
    generateSnippets(data, fullUrl);

    // Show result
    resultArea.style.display = 'block';
    resultArea.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function generateSnippets(data, fullUrl) {
    // 1. cURL Snippet
    let curl = `curl -X ${data.method} "${fullUrl}"`;
    if (Array.isArray(data.headers)) {
      data.headers.forEach(h => {
        curl += ` \\\n  -H "${h.key}: ${h.value}"`;
      });
    }
    if (data.body && data.body.trim()) {
      let cleanBody = data.body;
      try {
        cleanBody = JSON.stringify(JSON.parse(data.body));
      } catch (e) {}
      const escapedBody = cleanBody.replace(/'/g, "'\\\\''");
      curl += ` \\\n  --data '${escapedBody}'`;
    }
    document.getElementById('code-curl').textContent = curl;

    // 2. JavaScript fetch Snippet
    const fetchOptions = {
      method: data.method,
    };
    if (Array.isArray(data.headers) && data.headers.length > 0) {
      fetchOptions.headers = {};
      data.headers.forEach(h => {
        fetchOptions.headers[h.key] = h.value;
      });
    }
    if (data.body && data.body.trim()) {
      try {
        fetchOptions.body = JSON.parse(data.body);
      } catch (e) {
        fetchOptions.body = data.body;
      }
    }

    let jsCode = `// Generated JavaScript Fetch Snippet\n`;
    jsCode += `const url = "${fullUrl}";\n\n`;
    jsCode += `const options = {\n  method: "${data.method}"`;
    if (fetchOptions.headers) {
      jsCode += `,\n  headers: ${JSON.stringify(fetchOptions.headers, null, 4).replace(/\\n/g, '\\n  ')}`;
    }
    if (fetchOptions.body) {
      jsCode += `,\n  body: JSON.stringify(${JSON.stringify(fetchOptions.body, null, 4).replace(/\\n/g, '\\n  ')})`;
    }
    jsCode += `\n};\n\n`;
    jsCode += `fetch(url, options)\n`;
    jsCode += `  .then(res => res.json())\n`;
    jsCode += `  .then(data => console.log(data))\n`;
    jsCode += `  .catch(err => console.error("Error:", err));`;
    document.getElementById('code-fetch').textContent = jsCode;

    // 3. Python requests Snippet
    let pyCode = `# Generated Python (requests) Snippet\n`;
    pyCode += `import requests\n\n`;
    pyCode += `url = "${data.url}"\n`;

    if (Array.isArray(data.query_params) && data.query_params.length > 0) {
      const paramsObj = {};
      data.query_params.forEach(p => { paramsObj[p.key] = p.value; });
      pyCode += `params = ${JSON.stringify(paramsObj, null, 4)}\n`;
    } else {
      pyCode += `params = {}\n`;
    }

    if (Array.isArray(data.headers) && data.headers.length > 0) {
      const headersObj = {};
      data.headers.forEach(h => { headersObj[h.key] = h.value; });
      pyCode += `headers = ${JSON.stringify(headersObj, null, 4)}\n`;
    } else {
      pyCode += `headers = {}\n`;
    }

    if (data.body && data.body.trim()) {
      try {
        const parsedBody = JSON.parse(data.body);
        pyCode += `json_data = ${JSON.stringify(parsedBody, null, 4)}\n\n`;
        pyCode += `response = requests.${data.method.toLowerCase()}(\n`;
        pyCode += `    url,\n`;
        pyCode += `    params=params,\n`;
        pyCode += `    headers=headers,\n`;
        pyCode += `    json=json_data\n`;
        pyCode += `)\n\n`;
      } catch (e) {
        pyCode += `payload = ${JSON.stringify(data.body)}\n\n`;
        pyCode += `response = requests.${data.method.toLowerCase()}(\n`;
        pyCode += `    url,\n`;
        pyCode += `    params=params,\n`;
        pyCode += `    headers=headers,\n`;
        pyCode += `    data=payload\n`;
        pyCode += `)\n\n`;
      }
    } else {
      pyCode += `\nresponse = requests.${data.method.toLowerCase()}(\n`;
      pyCode += `    url,\n`;
      pyCode += `    params=params,\n`;
      pyCode += `    headers=headers\n`;
      pyCode += `)\n\n`;
    }

    pyCode += `print(f"Status: {response.status_code}")\n`;
    pyCode += `print(response.json())`;
    document.getElementById('code-python').textContent = pyCode;
  }

  /* -------------------------------------------------------------------------
     Postman-style Live Request Builder & Execution Logic
  -------------------------------------------------------------------------- */

  function prefillBuilder(data) {
    const fullUrl = buildFullUrl(data.url, data.query_params);
    document.getElementById('builder-method').value = data.method || 'GET';
    document.getElementById('builder-url').value = fullUrl;

    // Headers list
    const headersList = document.getElementById('builder-headers-list');
    headersList.replaceChildren();

    if (Array.isArray(data.headers) && data.headers.length > 0) {
      data.headers.forEach(h => {
        addHeaderRow(h.key || '', h.value || '');
      });
    }

    // Body
    let initialBody = '';
    if (data.body && data.body.trim()) {
      try {
        initialBody = JSON.stringify(JSON.parse(data.body), null, 2);
      } catch (e) {
        initialBody = data.body;
      }
    }
    document.getElementById('builder-body').value = initialBody;

    // Hide any previous response panel & check placeholders
    document.getElementById('send-response-panel').style.display = 'none';
    hideSendError();
    checkPlaceholders();
  }

  function addHeaderRow(key = '', val = '') {
    const container = document.getElementById('builder-headers-list');
    const row = document.createElement('div');
    row.className = 'header-row';

    const keyInput = document.createElement('input');
    keyInput.type = 'text';
    keyInput.placeholder = 'Header name (e.g. Authorization)';
    keyInput.className = 'header-key';
    keyInput.value = key;
    keyInput.setAttribute('aria-label', 'Header name');
    keyInput.addEventListener('input', checkPlaceholders);

    const valInput = document.createElement('input');
    valInput.type = 'text';
    valInput.placeholder = 'Value';
    valInput.className = 'header-val';
    valInput.value = val;
    valInput.setAttribute('aria-label', 'Header value');
    valInput.addEventListener('input', checkPlaceholders);

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'btn-remove-header';
    removeBtn.title = 'Remove header';
    removeBtn.setAttribute('aria-label', 'Remove header');
    removeBtn.textContent = '✕';
    removeBtn.onclick = () => {
      row.remove();
      checkPlaceholders();
    };

    row.append(keyInput, valInput, removeBtn);
    container.appendChild(row);
  }

  function hasPlaceholder(text) {
    if (!text || typeof text !== 'string') return false;
    // Check for YOUR_API_KEY, OWNER/REPO, YOUR_ followed by uppercase letters, or common ALL_CAPS placeholders
    return /YOUR_[A-Z0-9_]+|OWNER\/REPO|\bYOUR_[A-Z]+\b|\b[A-Z0-9_]{3,}\/[A-Z0-9_]{3,}\b/.test(text);
  }

  function checkPlaceholders() {
    const url = document.getElementById('builder-url').value;
    const body = document.getElementById('builder-body').value;
    let found = hasPlaceholder(url) || hasPlaceholder(body);

    const rows = document.querySelectorAll('.header-row');
    rows.forEach(r => {
      const k = r.querySelector('.header-key').value;
      const v = r.querySelector('.header-val').value;
      if (hasPlaceholder(k) || hasPlaceholder(v)) {
        found = true;
      }
    });

    const notice = document.getElementById('builder-placeholder-notice');
    notice.style.display = found ? 'flex' : 'none';
    return found;
  }

  function formatBytes(bytes) {
    if (!bytes || bytes === 0) return '0 B';
    if (bytes < 1024) return bytes + ' B';
    const kb = bytes / 1024;
    if (kb < 1024) return kb.toFixed(1) + ' KB';
    return (kb / 1024).toFixed(2) + ' MB';
  }

  async function handleSendRequest() {
    const method = document.getElementById('builder-method').value;
    const url = document.getElementById('builder-url').value.trim();
    const bodyText = document.getElementById('builder-body').value;

    if (!url) {
      showSendError('Please enter a target URL to send the request.');
      return;
    }

    // Build headers array
    const headers = [];
    const rows = document.querySelectorAll('.header-row');
    rows.forEach(r => {
      const k = r.querySelector('.header-key').value.trim();
      const v = r.querySelector('.header-val').value;
      if (k) {
        headers.push({ key: k, value: v });
      }
    });

    hideSendError();
    sendBtn.classList.add('loading');
    sendBtn.disabled = true;

    try {
      const response = await fetch('/api/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({
          method: method,
          url: url,
          headers: headers,
          body: bodyText ? bodyText : null
        })
      });

      // Handle server-level error codes
      if (response.status === 400) {
        const err = await response.json().catch(() => ({}));
        showSendError(err.detail || 'Invalid request input.');
        return;
      }

      if (response.status === 403) {
        showSendError("This address can't be called from here (private or internal addresses are blocked).");
        return;
      }

      if (response.status === 429) {
        const retryHeader = response.headers.get('retry-after');
        let remainingSeconds = parseInt(retryHeader, 10);
        if (isNaN(remainingSeconds) || remainingSeconds <= 0) remainingSeconds = 60;

        showSendError(`Too many requests, try again in ${remainingSeconds} seconds`);
        sendBtn.disabled = true;

        if (sendCountdownTimer) clearInterval(sendCountdownTimer);
        sendCountdownTimer = setInterval(() => {
          remainingSeconds -= 1;
          if (remainingSeconds <= 0) {
            clearInterval(sendCountdownTimer);
            hideSendError();
            sendBtn.disabled = false;
          } else {
            showSendError(`Too many requests, try again in ${remainingSeconds} seconds`);
          }
        }, 1000);
        return;
      }

      if (response.status === 502) {
        showSendError("Couldn't reach that server.");
        return;
      }

      if (response.status === 504) {
        showSendError("The request timed out after 10 seconds.");
        return;
      }

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        showSendError(err.detail || `Server returned error (${response.status})`);
        return;
      }

      const sendResult = await response.json();
      renderExecutionResponse(sendResult);
    } catch (err) {
      showSendError("Network error connecting to the proxy server.");
    } finally {
      sendBtn.classList.remove('loading');
      if (!sendCountdownTimer) {
        sendBtn.disabled = false;
      }
    }
  }

  function renderExecutionResponse(result) {
    const panel = document.getElementById('send-response-panel');
    const resp = result.response || {};
    const req = result.request || {};
    const redirects = result.redirects || [];

    // Summary bar - Status badge
    const badge = document.getElementById('resp-status-badge');
    const statusCode = resp.status || 0;
    const reason = resp.reason || '';
    badge.textContent = `${statusCode} ${reason}`;

    // Color by HTTP status class
    badge.className = 'status-badge';
    if (statusCode >= 200 && statusCode < 300) {
      badge.classList.add('status-2xx');
    } else if (statusCode >= 300 && statusCode < 400) {
      badge.classList.add('status-3xx');
    } else {
      badge.classList.add('status-4xx');
    }

    // Metrics
    document.getElementById('resp-time').textContent = `${resp.time_ms || 0} ms`;
    document.getElementById('resp-size').textContent = formatBytes(resp.size_bytes || 0);

    // Truncated flag
    const truncatedTag = document.getElementById('resp-truncated-tag');
    truncatedTag.style.display = resp.truncated ? 'inline-block' : 'none';

    // Redirects trail
    const redirectsBox = document.getElementById('resp-redirects-box');
    if (Array.isArray(redirects) && redirects.length > 0) {
      redirectsBox.textContent = 'Redirected via: ' + redirects.join(' → ');
      redirectsBox.style.display = 'block';
    } else {
      redirectsBox.textContent = '';
      redirectsBox.style.display = 'none';
    }

    // Optional Note box (for binary or truncated data)
    const noteBox = document.getElementById('resp-note-box');
    if (resp.note) {
      noteBox.textContent = resp.note;
      noteBox.style.display = 'block';
    } else {
      noteBox.textContent = '';
      noteBox.style.display = 'none';
    }

    // Body content formatting
    const bodyContent = document.getElementById('resp-body-content');
    const bodyLabel = document.getElementById('body-format-label');
    if (resp.is_json && resp.body) {
      try {
        bodyContent.textContent = JSON.stringify(JSON.parse(resp.body), null, 2);
        bodyLabel.textContent = 'Response Body (JSON)';
      } catch (e) {
        bodyContent.textContent = resp.body;
        bodyLabel.textContent = 'Response Body';
      }
    } else {
      bodyContent.textContent = resp.body || (resp.note ? '' : '(Empty response)');
      bodyLabel.textContent = 'Response Body';
    }

    // Response Headers Table
    const resHeadersTbody = document.getElementById('resp-headers-tbody');
    resHeadersTbody.replaceChildren();
    if (Array.isArray(resp.headers) && resp.headers.length > 0) {
      resp.headers.forEach(h => {
        const tr = document.createElement('tr');
        const tdK = document.createElement('td');
        tdK.className = 'key-col';
        tdK.textContent = h.key;
        const tdV = document.createElement('td');
        tdV.className = 'val-col';
        tdV.textContent = h.value;
        tr.append(tdK, tdV);
        resHeadersTbody.appendChild(tr);
      });
    }

    // Request Headers Table (actually sent)
    const reqHeadersTbody = document.getElementById('req-headers-tbody');
    reqHeadersTbody.replaceChildren();
    if (Array.isArray(req.headers) && req.headers.length > 0) {
      req.headers.forEach(h => {
        const tr = document.createElement('tr');
        const tdK = document.createElement('td');
        tdK.className = 'key-col';
        tdK.textContent = h.key;
        const tdV = document.createElement('td');
        tdV.className = 'val-col';
        tdV.textContent = h.value;
        tr.append(tdK, tdV);
        reqHeadersTbody.appendChild(tr);
      });
    }

    // Show response panel
    panel.style.display = 'block';
    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function selectTab(tabKey) {
    ['curl', 'fetch', 'python'].forEach(key => {
      const tabBtn = document.getElementById(`tab-${key}`);
      const panel = document.getElementById(`snippet-${key}`);
      if (key === tabKey) {
        tabBtn.classList.add('active');
        tabBtn.setAttribute('aria-selected', 'true');
        panel.classList.add('active');
      } else {
        tabBtn.classList.remove('active');
        tabBtn.setAttribute('aria-selected', 'false');
        panel.classList.remove('active');
      }
    });
  }

  function selectResponseTab(tabKey) {
    ['body', 'resheaders', 'reqheaders'].forEach(key => {
      const tabBtn = document.getElementById(`resptab-${key}`);
      const panel = document.getElementById(`resppanel-${key}`);
      if (key === tabKey) {
        tabBtn.classList.add('active');
        tabBtn.setAttribute('aria-selected', 'true');
        panel.classList.add('active');
      } else {
        tabBtn.classList.remove('active');
        tabBtn.setAttribute('aria-selected', 'false');
        panel.classList.remove('active');
      }
    });
  }

  function copyCode(elementId, btnElement) {
    const text = document.getElementById(elementId).textContent;
    copyToClipboard(text, btnElement);
  }

  function copyFullUrl(btnElement) {
    const text = document.getElementById('res-url').textContent;
    copyToClipboard(text, btnElement);
  }

  function copyToClipboard(text, btnElement) {
    navigator.clipboard.writeText(text).then(() => {
      const label = btnElement.querySelector('.copy-label') || btnElement;
      const originalText = label.textContent;
      label.textContent = 'Copied!';
      btnElement.style.borderColor = 'var(--success)';
      btnElement.style.color = 'var(--success)';

      setTimeout(() => {
        label.textContent = originalText;
        btnElement.style.borderColor = '';
        btnElement.style.color = '';
      }, 1800);
    }).catch(err => {
      console.error('Clipboard copy failed:', err);
    });
  }
</script>

</body>
</html>
"""


def get_html_page() -> str:
    """Return the single-file HTML/CSS/JS frontend application string."""
    return HTML_CONTENT
