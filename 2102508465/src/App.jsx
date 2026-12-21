
import { useEffect, useState } from 'react'
import './App.css'

const initialCode = `numbers = [10, 20, 30]
print(numbers[5])`

const navigation = [
  { id: 'dashboard', icon: '⌂', label: 'Dashboard' },
  { id: 'debugger', icon: '⌘', label: 'AI Code Debugger' },
  { id: 'history', icon: '◷', label: 'Debug History' },
  { id: 'playground', icon: '⌘', label: 'API Playground' },
  { id: 'docs', icon: '▤', label: 'API Documentation' },
  { id: 'settings', icon: '⚙', label: 'Settings' },
]

const languages = ['Python', 'JavaScript', 'Java', 'C', 'C++']

async function apiRequest(endpoint, options = {}) {
  const response = await fetch(endpoint, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  })

  const result = await response.json()

  if (!response.ok || !result.success) {
    throw new Error(result.error?.message || 'Request failed. Please try again.')
  }

  return result
}

function App() {
  const [activePage, setActivePage] = useState('dashboard')
  const [language, setLanguage] = useState('Python')
  const [code, setCode] = useState(initialCode)
  const [analysis, setAnalysis] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [history, setHistory] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('codemind-history') || '[]')
    } catch {
      return []
    }
  })
  const [, setHealth] = useState('Checking...')
  const [apiResult, setApiResult] = useState(null)
  const [settings, setSettings] = useState({
    showTips: true,
    saveHistory: true,
  })

  useEffect(() => {
    localStorage.setItem('codemind-history', JSON.stringify(history))
  }, [history])

  useEffect(() => {
    apiRequest('/api/health')
      .then(() => setHealth('Connected'))
      .catch(() => setHealth('Offline'))
  }, [])

  async function debugCode() {
    if (!code.trim()) {
      setError('Please enter your code first.')
      return
    }

    setLoading(true)
    setError('')
    setAnalysis(null)

    try {
      const result = await apiRequest('/api/debug', {
        method: 'POST',
        body: JSON.stringify({ language, code }),
      })

      setAnalysis(result.data)

      if (settings.saveHistory) {
        setHistory(previous => [
          {
            id: Date.now(),
            language,
            code,
            analysis: result.data,
            date: new Date().toLocaleString(),
          },
          ...previous,
        ])
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  async function explainError() {
    const errorMessage = window.prompt('Enter the error message:')
    if (!errorMessage?.trim()) return

    setLoading(true)
    setError('')
    setAnalysis(null)

    try {
      const result = await apiRequest('/api/explain', {
        method: 'POST',
        body: JSON.stringify({ language, code, errorMessage }),
      })
      setAnalysis(result.data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  async function testApi() {
    setApiResult(null)
    try {
      const result = await apiRequest('/api/debug', {
        method: 'POST',
        body: JSON.stringify({ language, code }),
      })
      setApiResult(result)
    } catch (err) {
      setApiResult({ success: false, error: { message: err.message } })
    }
  }

  function openHistory(item) {
    setLanguage(item.language)
    setCode(item.code)
    setAnalysis(item.analysis)
    setActivePage('debugger')
    setError('')
  }

  function clearHistory() {
    if (window.confirm('Delete all debugging history?')) {
      setHistory([])
    }
  }

  const pageTitle = navigation.find(item => item.id === activePage)?.label

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">C</div>
          <div>
            <h2>CodeMind<span> AI</span></h2>
            <small>INTELLIGENT DEBUGGING</small>
          </div>
        </div>

        <div className="nav-label">WORKSPACE</div>

        <nav className="navigation">
          {navigation.map(item => (
            <button
              key={item.id}
              className={`nav-item ${activePage === item.id ? 'active' : ''}`}
              onClick={() => setActivePage(item.id)}
            >
              <span className="nav-icon">{item.icon}</span>
              {item.label}
              {item.id === 'debugger' && <span className="nav-dot" />}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="profile">
            <div className="avatar">CM</div>
            <div>
              <strong>CodeMind User</strong>
              <small>Developer workspace</small>
            </div>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div>
            <div className="breadcrumb">Workspace / <strong>{pageTitle}</strong></div>
            <h1>{pageTitle}</h1>
          </div>
          <div className="topbar-right">
            <div className="top-avatar">CM</div>
          </div>
        </header>

        <div className="page-content">

          {activePage === 'dashboard' && (
            <>
              <section className="welcome-banner">
                <div>
                  <span className="eyebrow">YOUR AI DEVELOPMENT PARTNER</span>
                  <h2>Debug smarter. Build better.</h2>
                  <p>Find bugs, understand errors and improve your code with AI-powered analysis.</p>
                  <button className="primary-button" onClick={() => setActivePage('debugger')}>
                    Start debugging <span>→</span>
                  </button>
                </div>
                <div className="banner-art">
                  <div className="art-symbol">{'{ }'}</div>
                  <div className="art-orbit orbit-one" />
                  <div className="art-orbit orbit-two" />
                </div>
              </section>

              <div className="section-heading">
                <div>
                  <h2>Workspace overview</h2>
                  <p>Your debugging activity at a glance.</p>
                </div>
              </div>

              <div className="stats-grid">
                <div className="stat-card">
                  <span className="stat-icon blue">⌘</span>
                  <p>Total analyses</p>
                  <h2>{history.length}</h2>
                  <small>Saved debugging sessions</small>
                </div>
                <div className="stat-card">
                  <span className="stat-icon purple">{'{ }'}</span>
                  <p>Supported languages</p>
                  <h2>5</h2>
                  <small>Python, JS, Java, C, C++</small>
                </div>
              </div>

              <div className="section-heading">
                <div>
                  <h2>Quick actions</h2>
                  <p>Choose what you want to do next.</p>
                </div>
              </div>

              <div className="quick-grid">
                <button className="quick-card" onClick={() => setActivePage('debugger')}>
                  <span className="quick-icon blue">⌘</span>
                  <strong>Debug code</strong>
                  <p>Find and fix programming errors.</p>
                  <span className="quick-arrow">→</span>
                </button>
                <button className="quick-card" onClick={() => setActivePage('playground')}>
                  <span className="quick-icon purple">⌁</span>
                  <strong>Test API</strong>
                  <p>Try your debugging API endpoints.</p>
                  <span className="quick-arrow">→</span>
                </button>
                <button className="quick-card" onClick={() => setActivePage('docs')}>
                  <span className="quick-icon green">▤</span>
                  <strong>Read documentation</strong>
                  <p>Explore API endpoints and responses.</p>
                  <span className="quick-arrow">→</span>
                </button>
              </div>

              <ActivityChart history={history} />

              <div className="section-heading">
                <div>
                  <h2>Recent activity</h2>
                  <p>Your latest debugging sessions.</p>
                </div>
                <button className="text-button" onClick={() => setActivePage('history')}>View all →</button>
              </div>

              <HistoryTable history={history.slice(0, 4)} onOpen={openHistory} />
            </>
          )}

          {activePage === 'debugger' && (
            <>
              <div className="intro-row">
                <div>
                  <h2>AI Code Debugger</h2>
                  <p>Paste your code and let Gemini identify the problem.</p>
                </div>
                <span className="ai-badge">✦ Powered by Gemini</span>
              </div>

              <div className="debug-layout">
                <section className="panel editor-panel">
                  <div className="panel-heading">
                    <div>
                      <strong>Code editor</strong>
                      <small>Write or paste your source code</small>
                    </div>
                    <select value={language} onChange={e => setLanguage(e.target.value)}>
                      {languages.map(item => <option key={item}>{item}</option>)}
                    </select>
                  </div>
                  <div className="editor-toolbar">
                    <span className="file-indicator">●</span>
                    <span>main.{language === 'Python' ? 'py' : language === 'JavaScript' ? 'js' : language === 'C++' ? 'cpp' : language.toLowerCase()}</span>
                    <span className="editor-language">{language}</span>
                  </div>
                  <textarea
                    className="code-editor"
                    value={code}
                    onChange={e => setCode(e.target.value)}
                    spellCheck="false"
                    placeholder="Paste your code here..."
                  />
                  <div className="editor-footer">
                    <span>{code.split('\n').length} lines · {code.length} characters</span>
                    <button className="clear-button" onClick={() => setCode('')}>Clear code</button>
                  </div>
                  <div className="editor-actions">
                    <button className="primary-button" disabled={loading} onClick={debugCode}>
                      {loading ? 'Analyzing...' : '✦  Analyze with AI'}
                    </button>
                    <button className="secondary-button" disabled={loading} onClick={explainError}>
                      Explain an error
                    </button>
                  </div>
                </section>

                <section className="panel results-panel">
                  <div className="panel-heading">
                    <div>
                      <strong>AI Analysis</strong>
                      <small>Gemini debugging results</small>
                    </div>
                    <span className="result-indicator">● Live</span>
                  </div>

                  {loading && (
                    <div className="empty-state">
                      <div className="loading-spinner" />
                      <h3>Analyzing your code...</h3>
                      <p>Gemini is reviewing your code and looking for potential issues.</p>
                    </div>
                  )}

                  {!loading && error && (
                    <div className="error-box">
                      <strong>Analysis failed</strong>
                      <p>{error}</p>
                    </div>
                  )}

                  {!loading && !error && !analysis && (
                    <div className="empty-state">
                      <div className="empty-icon">✦</div>
                      <h3>Your analysis appears here</h3>
                      <p>Submit your code to receive an explanation, root cause and corrected code.</p>
                      <div className="feature-pills">
                        <span>Error detection</span>
                        <span>Root cause</span>
                        <span>Code correction</span>
                      </div>
                    </div>
                  )}

                  {!loading && analysis && (
                    <div className="analysis-content">
                      <div className={`analysis-status ${analysis.hasErrors ? 'has-errors' : 'no-errors'}`}>
                        <strong>{analysis.hasErrors ? '⚠ Issues detected' : '✓ No errors detected'}</strong>
                      </div>
                      <h3>Summary</h3>
                      <p>{analysis.summary}</p>
                      <h3>Root cause</h3>
                      <p>{analysis.rootCause}</p>
                      <h3>Why it occurs</h3>
                      <p>{analysis.whyItOccurs}</p>
                      <h3>Suggested solution</h3>
                      <p>{analysis.suggestedSolution}</p>

                      {analysis.correctedCode && (
                        <>
                          <h3>Corrected code</h3>
                          <pre className="corrected-code">{analysis.correctedCode}</pre>
                          <button className="secondary-button" onClick={() => {
                            navigator.clipboard?.writeText(analysis.correctedCode)
                          }}>Copy corrected code</button>
                        </>
                      )}

                      {analysis.debuggingRecommendations?.length > 0 && (
                        <>
                          <h3>Recommendations</h3>
                          <ul className="recommendations">
                            {analysis.debuggingRecommendations.map((item, index) => <li key={index}>{item}</li>)}
                          </ul>
                        </>
                      )}
                    </div>
                  )}
                </section>
              </div>
            </>
          )}

          {activePage === 'history' && (
            <>
              <div className="intro-row">
                <div>
                  <h2>Debug History</h2>
                  <p>Review and revisit your previous AI analyses.</p>
                </div>
                <button className="secondary-button" onClick={clearHistory}>Clear history</button>
              </div>
              <HistoryTable history={history} onOpen={openHistory} />
            </>
          )}

          {activePage === 'playground' && (
            <>
              <div className="intro-row">
                <div>
                  <h2>API Playground</h2>
                  <p>Test your CodeMind AI debugging endpoint.</p>
                </div>
                <span className="ai-badge">REST API</span>
              </div>
              <section className="panel playground-panel">
                <div className="panel-heading">
                  <div>
                    <strong>POST /api/debug</strong>
                    <small>Send a debugging request</small>
                  </div>
                  <span className="method-badge">POST</span>
                </div>
                <label>Language</label>
                <select value={language} onChange={e => setLanguage(e.target.value)}>
                  {languages.map(item => <option key={item}>{item}</option>)}
                </select>
                <label>Request body · Code</label>
                <textarea className="playground-editor" value={code} onChange={e => setCode(e.target.value)} spellCheck="false" />
                <button className="primary-button" onClick={testApi}>▶ Send request</button>
                {apiResult && (
                  <div className="api-response">
                    <strong>Response</strong>
                    <pre>{JSON.stringify(apiResult, null, 2)}</pre>
                  </div>
                )}
              </section>
            </>
          )}

          {activePage === 'docs' && (
            <>
              <div className="intro-row">
                <div>
                  <h2>API Documentation</h2>
                  <p>Integrate CodeMind AI with your own applications.</p>
                </div>
                <span className="ai-badge">API v1</span>
              </div>
              <section className="panel docs-panel">
                <h3>Authentication</h3>
                <p>Protected API routes require an X-API-Key header. Keep your application key on a trusted server. Never expose it in browser code.</p>
                <h3>1. Health check</h3>
                <Endpoint method="GET" path="/api/health" description="Checks whether the CodeMind backend is running." />
                <h3>2. Get supported languages</h3>
                <Endpoint method="GET" path="/api/languages" description="Returns supported programming languages. Requires authentication." />
                <h3>3. Debug code</h3>
                <Endpoint method="POST" path="/api/debug" description="Analyzes source code and returns AI debugging results." />
                <pre>{`{
  "language": "Python",
  "code": "print('Hello World')"
}`}</pre>
                <h3>4. Explain an error</h3>
                <Endpoint method="POST" path="/api/explain" description="Explains a supplied error message, with optional source code." />
                <pre>{`{
  "language": "Python",
  "code": "print(numbers[5])",
  "errorMessage": "IndexError: list index out of range"
}`}</pre>
                <h3>Successful response</h3>
                <pre>{`{
  "success": true,
  "data": {
    "summary": "...",
    "hasErrors": true,
    "rootCause": "...",
    "whyItOccurs": "...",
    "suggestedSolution": "...",
    "correctedCode": "...",
    "debuggingRecommendations": []
  }
}`}</pre>
                <h3>HTTP status codes</h3>
                <ul className="recommendations">
                  <li>200 — Request successful</li>
                  <li>400 — Validation error</li>
                  <li>401 — Invalid or missing API key</li>
                  <li>429 — Rate limit exceeded</li>
                  <li>502 — Gemini service unavailable</li>
                  <li>503 — Service or credentials not configured</li>
                </ul>
              </section>
            </>
          )}

          {activePage === 'settings' && (
            <>
              <div className="intro-row">
                <div>
                  <h2>Settings</h2>
                  <p>Manage your local application preferences.</p>
                </div>
              </div>
              <section className="panel settings-panel">
                <h3>Application preferences</h3>
                <div className="setting-row">
                  <div>
                    <strong>Save debugging history</strong>
                    <p>Store your previous analysis sessions in this browser.</p>
                  </div>
                  <input type="checkbox" checked={settings.saveHistory} onChange={e => setSettings(s => ({ ...s, saveHistory: e.target.checked }))} />
                </div>
                <div className="setting-row">
                  <div>
                    <strong>Show helpful tips</strong>
                    <p>Enable helpful guidance in your workspace.</p>
                  </div>
                  <input type="checkbox" checked={settings.showTips} onChange={e => setSettings(s => ({ ...s, showTips: e.target.checked }))} />
                </div>
                <button className="secondary-button" onClick={() => {
                  apiRequest('/api/health').then(() => setHealth('Connected')).catch(() => setHealth('Offline'))
                }}>Check connection</button>
              </section>
            </>
          )}

        </div>
        <footer className="app-footer">
          <span>© 2026 CodeMind AI</span>
          <span>Built for smarter debugging <strong>✦</strong></span>
        </footer>
      </main>
    </div>
  )
}

function ActivityChart({ history }) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today)
    date.setDate(today.getDate() - (6 - index))
    const count = history.filter(item => {
      const createdAt = new Date(Number(item.id))
      return createdAt.getFullYear() === date.getFullYear()
        && createdAt.getMonth() === date.getMonth()
        && createdAt.getDate() === date.getDate()
    }).length

    return {
      date,
      count,
      key: `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`,
    }
  })
  const peak = Math.max(...days.map(day => day.count), 1)
  const total = days.reduce((sum, day) => sum + day.count, 0)
  const formatDay = new Intl.DateTimeFormat(undefined, { weekday: 'short' })

  return (
    <section className="activity-chart panel" aria-label="Analysis activity over the last seven days">
      <div className="activity-chart-heading">
        <div>
          <h2>Analysis activity</h2>
          <p>Your saved AI analyses over the last 7 days.</p>
        </div>
        <span><strong>{total}</strong> this week</span>
      </div>
      <div className="activity-chart-bars" role="img" aria-label={`${total} analyses in the last seven days`}>
        {days.map((day, index) => (
          <div className="activity-chart-day" key={day.key}>
            <span className="activity-chart-count">{day.count || ''}</span>
            <div className="activity-chart-track">
              <span
                className={`activity-chart-bar ${index === days.length - 1 ? 'today' : ''}`}
                style={{ height: `${day.count ? Math.max(12, (day.count / peak) * 100) : 5}%` }}
              />
            </div>
            <span className="activity-chart-label">{formatDay.format(day.date)}</span>
          </div>
        ))}
      </div>
    </section>
  )
}

function HistoryTable({ history, onOpen }) {
  if (!history.length) {
    return (
      <div className="panel empty-history">
        <div className="empty-icon">◷</div>
        <h3>No debugging history yet</h3>
        <p>Your saved AI analyses will appear here.</p>
      </div>
    )
  }

  return (
    <div className="panel table-panel">
      <div className="history-table">
        <div className="history-row history-header">
          <span>LANGUAGE</span>
          <span>ANALYSIS</span>
          <span>DATE</span>
          <span>ACTION</span>
        </div>
        {history.map(item => (
          <div className="history-row" key={item.id}>
            <strong>{item.language}</strong>
            <span>{item.analysis.summary}</span>
            <span>{item.date}</span>
            <button className="text-button" onClick={() => onOpen(item)}>Open →</button>
          </div>
        ))}
      </div>
    </div>
  )
}

function Endpoint({ method, path, description }) {
  return (
    <div className="endpoint">
      <div><span className={`method-badge ${method.toLowerCase()}`}>{method}</span><code>{path}</code></div>
      <p>{description}</p>
    </div>
  )
}

export default App
