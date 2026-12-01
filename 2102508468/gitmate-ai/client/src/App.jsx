import { isValidElement, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle, ArrowRight, BookOpen, Check,
  CheckCircle2, ChevronDown, ChevronRight, Clock3, Code2, Copy,
  ExternalLink, FileCode2, FileText, FolderGit2, GitBranch, GitCommit,
  GitFork, LayoutDashboard, Loader2, Menu, MessageSquare,
  Plus, RefreshCw, Search, Send, Settings, ShieldCheck, Sparkles,
  Terminal, Trash2, X, XCircle
} from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import { createLowlight } from 'lowlight'
import bash from 'highlight.js/lib/languages/bash'
import css from 'highlight.js/lib/languages/css'
import diff from 'highlight.js/lib/languages/diff'
import javascript from 'highlight.js/lib/languages/javascript'
import json from 'highlight.js/lib/languages/json'
import python from 'highlight.js/lib/languages/python'
import sql from 'highlight.js/lib/languages/sql'
import typescript from 'highlight.js/lib/languages/typescript'
import xml from 'highlight.js/lib/languages/xml'
import yaml from 'highlight.js/lib/languages/yaml'

const API = `${import.meta.env.VITE_API_URL || 'http://localhost:5000/api'}`

const suggestions = [
  { icon: GitBranch, title: 'Create a feature branch', prompt: 'Show me a safe workflow to create and switch to a feature branch.' },
  { icon: Terminal, title: 'Undo my last commit', prompt: 'How can I undo my last commit while keeping my changes?' },
  { icon: GitFork, title: 'Resolve a merge conflict', prompt: 'Walk me through resolving a merge conflict safely.' },
  { icon: Code2, title: 'Explain a Git error', prompt: 'I got this Git error: [paste the error]. What does it mean and how do I fix it?' }
]

function createChat() {
  return {
    id: crypto.randomUUID(),
    title: 'New conversation',
    messages: [],
    updatedAt: Date.now()
  }
}

function readStorage(key, fallback) {
  try {
    const stored = localStorage.getItem(key)
    return stored ? JSON.parse(stored) : fallback
  } catch {
    return fallback
  }
}

async function request(path, options) {
  const response = await fetch(`${API}${path}`, options)
  let data
  try {
    data = await response.json()
  } catch {
    throw new Error('The server returned an invalid response.')
  }
  if (!response.ok || data.success === false) {
    throw new Error(data.error || `Request failed (${response.status}).`)
  }
  return data
}

function PenguinMark({ size = 38 }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 44 44" fill="none">
      <ellipse cx="22" cy="21" rx="15" ry="19" fill="#101116" stroke="#000" strokeWidth="2" />
      <ellipse cx="22" cy="25" rx="9" ry="12" fill="#fff" />
      <circle cx="17" cy="14" r="1.7" fill="#fff" />
      <circle cx="27" cy="14" r="1.7" fill="#fff" />
      <path d="m19 18 3-2 3 2-3 2-3-2Z" fill="#FFD43B" stroke="#111" strokeWidth=".7" />
      <ellipse cx="15" cy="40" rx="5" ry="2" fill="#F4BD27" />
      <ellipse cx="29" cy="40" rx="5" ry="2" fill="#F4BD27" />
    </svg>
  )
}

function getPlainText(children) {
  if (typeof children === 'string' || typeof children === 'number') return String(children)
  if (Array.isArray(children)) return children.map(getPlainText).join('')
  if (isValidElement(children)) return getPlainText(children.props.children)
  return ''
}

const syntaxLanguages = createLowlight({
  bash,
  sh: bash,
  css,
  diff,
  javascript,
  js: javascript,
  jsx: javascript,
  json,
  python,
  py: python,
  sql,
  typescript,
  ts: typescript,
  tsx: typescript,
  xml,
  html: xml,
  yaml,
  yml: yaml
})
const supportedSyntaxLanguages = new Set(syntaxLanguages.listLanguages())

function rehypeHighlightSelected() {
  return tree => {
    function walk(node, insidePre = false) {
      const isElement = node.type === 'element'
      const isCodeBlock = isElement && insidePre && node.tagName === 'code'
      if (isCodeBlock) {
        const code = node.children.map(child => child.value || '').join('')
        const classNames = Array.isArray(node.properties.className) ? node.properties.className : []
        const languageClass = classNames.find(name => String(name).startsWith('language-'))
        const language = languageClass?.slice('language-'.length).toLowerCase()
        let highlighted

        if (language && supportedSyntaxLanguages.has(language)) {
          highlighted = syntaxLanguages.highlight(language, code)
        } else if (!language) {
          highlighted = syntaxLanguages.highlightAuto(code, {
            subset: ['javascript', 'typescript', 'bash', 'json', 'python', 'css', 'xml']
          })
        }

        if (highlighted) node.children = highlighted.children
        node.properties.className = [...new Set([...classNames, 'hljs'])]
        return
      }

      for (const child of node.children || []) {
        walk(child, insidePre || (isElement && node.tagName === 'pre'))
      }
    }

    walk(tree)
  }
}

function CodeBlock({ language, code, highlighted }) {
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState('')

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setCopyError('')
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      setCopied(false)
      setCopyError('Clipboard access denied')
    }
  }

  return (
    <div className="code-block">
      <div className="code-toolbar">
        <span>{language || 'code'}</span>
        <button onClick={copy} type="button" aria-label="Copy code">
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied ? 'Copied' : copyError || 'Copy'}
        </button>
      </div>
      <pre><code className="hljs">{highlighted}</code></pre>
    </div>
  )
}

function MarkdownMessage({ content }) {
  return (
    <ReactMarkdown
      rehypePlugins={[rehypeHighlightSelected]}
      components={{
        code({ children, className }) {
          if (className?.includes('hljs') || className?.includes('language-')) {
            const language = className.match(/language-([\w-]+)/)?.[1] || 'code'
            const plainCode = getPlainText(children).replace(/\n$/, '')
            return <CodeBlock language={language} code={plainCode} highlighted={children} />
          }
          return <code className="inline-code">{children}</code>
        },
        pre({ children }) {
          return <>{children}</>
        },
        h1({ children }) {
          return <h3 className="message-heading">{children}</h3>
        },
        h2({ children }) {
          return <h3 className="message-heading">{children}</h3>
        },
        h3({ children }) {
          return <h3 className="message-heading">{children}</h3>
        },
        ul({ children }) {
          return <ul className="message-list">{children}</ul>
        },
        ol({ children }) {
          return <ol className="message-list">{children}</ol>
        },
        img() {
          return null
        }
      }}
    >
      {content}
    </ReactMarkdown>
  )
}

function StatCard({ icon: Icon, label, value, detail }) {
  return (
    <article className="stat-card">
      <div className="stat-card-icon"><Icon size={17} /></div>
      <div className="stat-card-label">{label}</div>
      <div className="stat-card-value">{value}</div>
      {detail && <div className="stat-card-detail">{detail}</div>}
    </article>
  )
}

function App() {
  const [chats, setChats] = useState(() => {
    const saved = readStorage('gitmate_chats', [])
    return Array.isArray(saved) ? saved : []
  })
  const [activeChatId, setActiveChatId] = useState(() => localStorage.getItem('gitmate_active_chat'))
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [repoOpen, setRepoOpen] = useState(false)
  const [repoMode, setRepoMode] = useState('github')
  const [repoPath, setRepoPath] = useState('')
  const [githubUrl, setGithubUrl] = useState('')
  const [repoLoading, setRepoLoading] = useState(false)
  const [repoError, setRepoError] = useState('')
  const [repoProgress, setRepoProgress] = useState('')
  const [repository, setRepository] = useState(() => readStorage('gitmate_repository', null))
  const [repositoryLoading, setRepositoryLoading] = useState(false)
  const [repositoryError, setRepositoryError] = useState('')
  const [activeView, setActiveView] = useState('chat')
  const [fileQuery, setFileQuery] = useState('')
  const [selectedFile, setSelectedFile] = useState(null)
  const [fileContent, setFileContent] = useState(null)
  const [fileLoading, setFileLoading] = useState(false)
  const [apiOnline, setApiOnline] = useState(null)
  const [aiConfigured, setAiConfigured] = useState(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)

  const activeChat = chats.find(chat => chat.id === activeChatId)
  const messages = activeChat?.messages || []
  const repoTitle = repository?.owner
    ? `${repository.owner}/${repository.name}`
    : repository?.name

  const fileGroups = useMemo(() => {
    if (!repository?.files) return []
    return repository.files.map(file => ({
      path: file,
      depth: file.split('/').length - 1
    }))
  }, [repository])
  const visibleFiles = useMemo(() => {
    const query = fileQuery.trim().toLowerCase()
    const matches = query
      ? fileGroups.filter(file => file.path.toLowerCase().includes(query))
      : fileGroups
    return matches.slice(0, 180)
  }, [fileGroups, fileQuery])
  const workingChanges = useMemo(() => {
    if (!repository) return []
    return [
      ...(repository.staged || []).map(file => ({ path: file, status: 'Staged' })),
      ...(repository.modified || []).map(file => ({ path: file, status: 'Modified' })),
      ...(repository.created || []).map(file => ({ path: file, status: 'Added' })),
      ...(repository.deleted || []).map(file => ({ path: file, status: 'Deleted' })),
      ...(repository.renamed || []).map(file => ({ path: file, status: 'Renamed' })),
      ...(repository.not_added || []).map(file => ({ path: file, status: 'Untracked' }))
    ]
  }, [repository])

  useEffect(() => {
    localStorage.setItem('gitmate_chats', JSON.stringify(chats))
  }, [chats])

  useEffect(() => {
    if (activeChatId) localStorage.setItem('gitmate_active_chat', activeChatId)
    else localStorage.removeItem('gitmate_active_chat')
  }, [activeChatId])

  useEffect(() => {
    if (repository) localStorage.setItem('gitmate_repository', JSON.stringify(repository))
    else localStorage.removeItem('gitmate_repository')
  }, [repository])

  useEffect(() => {
    let active = true
    request('/health')
      .then(data => {
        if (active) {
          setApiOnline(true)
          setAiConfigured(Boolean(data.aiConfigured))
        }
      })
      .catch(() => { if (active) setApiOnline(false) })

    return () => { active = false }
  }, [repository?.id])

  useEffect(() => {
    if (!repository?.id) return undefined
    let active = true
    request(`/repository/${encodeURIComponent(repository.id)}`)
      .then(data => { if (active) setRepository(data.repository) })
      .catch(() => {
        if (active) {
          setRepository(null)
          setRepositoryError('Reconnect this repository to continue using its analysis.')
        }
      })

    return () => { active = false }
  }, [repository?.id])

  const newConversation = () => {
    if (loading) return
    const chat = createChat()
    setChats(previous => [chat, ...previous])
    setActiveChatId(chat.id)
    setMessage('')
    setError('')
    setActiveView('chat')
    setSidebarOpen(false)
  }

  const deleteChat = id => {
    const remaining = chats.filter(chat => chat.id !== id)
    setChats(remaining)
    if (activeChatId === id) setActiveChatId(remaining[0]?.id || null)
  }

  const sendMessage = async (value = message) => {
    const prompt = value.trim()
    if (!prompt || loading) return

    let chatId = activeChatId
    let previousMessages = messages
    if (!chatId || !chats.some(chat => chat.id === chatId)) {
      const chat = createChat()
      chatId = chat.id
      previousMessages = []
      setChats(previous => [chat, ...previous])
      setActiveChatId(chat.id)
    }

    const updatedMessages = [...previousMessages, { role: 'user', content: prompt }]
    setChats(previous => previous.map(chat => chat.id === chatId
      ? {
          ...chat,
          title: chat.messages.length === 0 ? prompt.slice(0, 42) : chat.title,
          messages: updatedMessages,
          updatedAt: Date.now()
        }
      : chat))
    setMessage('')
    setLoading(true)
    setError('')

    try {
      const data = await request('/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: updatedMessages,
          ...(repository?.id ? { repositoryId: repository.id } : {})
        })
      })
      setChats(previous => previous.map(chat => chat.id === chatId
        ? {
            ...chat,
            messages: [...chat.messages, { role: 'assistant', content: data.reply }],
            updatedAt: Date.now()
          }
        : chat))
    } catch (sendError) {
      setError(sendError.message || 'Could not connect to GitMate AI.')
    } finally {
      setLoading(false)
    }
  }

  const connectRepository = async event => {
    event.preventDefault()
    const value = repoMode === 'github' ? githubUrl.trim() : repoPath.trim()
    if (!value || repoLoading) return

    setRepoLoading(true)
    setRepoError('')
    setRepoProgress(repoMode === 'github' ? 'Cloning and indexing the repository…' : 'Inspecting and indexing the local repository…')
    try {
      const data = await request(repoMode === 'github' ? '/repository/github' : '/repository/local', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(repoMode === 'github' ? { url: value } : { repoPath: value })
      })
      setRepository(data.repository)
      setRepositoryError('')
      setRepoOpen(false)
      setRepoPath('')
      setGithubUrl('')
      setActiveView('analysis')
      setSelectedFile(null)
      setFileContent(null)
    } catch (connectError) {
      setRepoError(connectError.message || 'Could not connect the repository.')
    } finally {
      setRepoLoading(false)
      setRepoProgress('')
    }
  }

  const refreshRepository = async () => {
    if (!repository?.id || repositoryLoading) return
    setRepositoryLoading(true)
    setRepositoryError('')
    try {
      const data = await request(`/repository/${encodeURIComponent(repository.id)}/refresh`, { method: 'POST' })
      setRepository(data.repository)
      if (selectedFile) await openFile(selectedFile)
    } catch (refreshError) {
      setRepositoryError(refreshError.message)
    } finally {
      setRepositoryLoading(false)
    }
  }

  const openFile = async filePath => {
    if (!repository?.id) return
    setSelectedFile(filePath)
    setFileLoading(true)
    setFileContent(null)
    try {
      const data = await request(`/repository/${encodeURIComponent(repository.id)}/file?path=${encodeURIComponent(filePath)}`)
      setFileContent(data.file)
    } catch (fileError) {
      setRepositoryError(fileError.message)
    } finally {
      setFileLoading(false)
    }
  }

  const disconnectRepository = async () => {
    if (repository?.id) {
      try {
        await request(`/repository/${encodeURIComponent(repository.id)}`, { method: 'DELETE' })
      } catch (disconnectError) {
        setRepoError(disconnectError.message)
        return
      }
    }
    setRepository(null)
    setSelectedFile(null)
    setFileContent(null)
    setActiveView('chat')
  }

  const clearHistory = () => {
    setChats([])
    setActiveChatId(null)
    setConfirmClear(false)
  }

  return (
    <div className="app-shell">
      {sidebarOpen && <button className="sidebar-scrim" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />}
      <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
        <div className="brand">
          <div className="brand-mark"><PenguinMark /></div>
          <div>
            <div className="brand-name">GitMate <span>AI</span></div>
            <div className="brand-caption">YOUR GIT COMPANION</div>
          </div>
          <button className="icon-button mobile-close" onClick={() => setSidebarOpen(false)} aria-label="Close sidebar"><X size={18} /></button>
        </div>

        <button className="new-chat-button" onClick={newConversation} disabled={loading}>
          <Plus size={17} /> New conversation
        </button>

        <div className="side-label">WORKSPACE</div>
        <button className={`repo-selector ${repository ? 'repo-selected' : ''}`} onClick={() => { setRepoError(''); setRepoOpen(true) }}>
          <FolderGit2 size={17} />
          <span>{repoTitle || 'Connect a repository'}</span>
          <ChevronDown size={15} className="repo-chevron" />
        </button>
        {repository && (
          <div className="connected-repo">
            <span className="connected-dot" />
            <span>{repository.source === 'github' ? 'GitHub repository' : 'Local repository'}</span>
            <span className="branch-label">{repository.branch || 'no branch'}</span>
          </div>
        )}

        <div className="side-label nav-label">TOOLS</div>
        <nav className="side-nav">
          <button className={activeView === 'analysis' ? 'nav-active' : ''} onClick={() => { setActiveView('analysis'); setSidebarOpen(false) }} disabled={!repository}>
            <LayoutDashboard size={17} /> Repository analysis
          </button>
          <button className={activeView === 'chat' ? 'nav-active' : ''} onClick={() => { setActiveView('chat'); setSidebarOpen(false) }}>
            <MessageSquare size={17} /> Git command assistant
          </button>
        </nav>

        <div className="history-heading">
          <span className="side-label">RECENT CONVERSATIONS</span>
          <span className="history-count">{chats.length}</span>
        </div>
        <div className="chat-history">
          {!chats.length
            ? <div className="empty-history"><Clock3 size={15} /> Your chats will appear here</div>
            : chats.map(chat => (
              <div key={chat.id} className={`history-item ${chat.id === activeChatId ? 'history-active' : ''}`}>
                <button onClick={() => { if (!loading) { setActiveChatId(chat.id); setActiveView('chat'); setError(''); setSidebarOpen(false) } }}>
                  <MessageSquare size={14} />
                  <span>{chat.title}</span>
                </button>
                <button className="delete-chat" title="Delete conversation" onClick={() => deleteChat(chat.id)} aria-label={`Delete ${chat.title}`}><X size={14} /></button>
              </div>
            ))}
        </div>

        <div className="sidebar-bottom">
          <button className="settings-link" onClick={() => setSettingsOpen(true)}><Settings size={17} /> Settings</button>
          <div className="sidebar-status">
            <div className="sidebar-avatar"><PenguinMark size={30} /></div>
            <div className="sidebar-status-copy">
              <strong>GitMate workspace</strong>
              <span><i className={apiOnline === false || aiConfigured === false ? 'status-offline' : ''} />{apiOnline === false ? 'Backend unavailable' : aiConfigured === false ? 'AI needs configuration' : apiOnline ? 'AI service connected' : 'Checking connection'}</span>
            </div>
          </div>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div className="topbar-title">
            <button className="icon-button mobile-menu" onClick={() => setSidebarOpen(true)} aria-label="Open navigation"><Menu size={19} /></button>
            <span className="topbar-mark"><PenguinMark size={31} /></span>
            <span className="crumb-home">GitMate</span><ChevronRight size={14} className="crumb-chevron" />
            <strong>{activeView === 'analysis' ? 'Repository analysis' : 'Git assistant'}</strong>
          </div>
          <div className="topbar-actions">
            {repository && (
              <button className="topbar-repo" onClick={() => setActiveView('analysis')}>
                <GitBranch size={14} /> {repository.branch || 'default'}
              </button>
            )}
            <span className="service-status"><i className={apiOnline === false || aiConfigured === false ? 'status-offline' : ''} />{apiOnline === false ? 'Offline' : aiConfigured === false ? 'AI setup needed' : apiOnline ? 'AI ready' : 'Connecting'}</span>
            <button className="topbar-connect" onClick={() => { setRepoError(''); setRepoOpen(true) }}>
              <FolderGit2 size={15} /> <span>{repository ? 'Repository' : 'Connect repository'}</span>
            </button>
          </div>
        </header>

        <div className="yellow-ribbon">
          <div><span className="ribbon-eyebrow">PENGUIN EDITION</span><strong>{repository ? repoTitle : 'A smarter way to work with Git'}</strong></div>
          <span className="ribbon-status"><span /> {repository ? 'Repository context enabled' : 'Ready when you are'}</span>
        </div>

        {activeView === 'analysis' ? (
          <section className="analysis-view">
            {repository ? (
              <>
                <div className="analysis-title-row">
                  <div>
                    <div className="eyebrow"><GitBranch size={14} /> REPOSITORY INTELLIGENCE</div>
                    <h1>{repoTitle}</h1>
                    <p>{repository.description || 'Repository structure, Git activity, and code at a glance.'}</p>
                  </div>
                  <div className="analysis-actions">
                    <button className="outline-button" onClick={refreshRepository} disabled={repositoryLoading}>
                      {repositoryLoading ? <Loader2 className="spin" size={15} /> : <RefreshCw size={15} />} Refresh
                    </button>
                    {repository.source === 'github' && (
                      <a className="outline-button" href={`https://github.com/${repository.owner}/${repository.name}`} target="_blank" rel="noreferrer">
                        <ExternalLink size={15} /> GitHub
                      </a>
                    )}
                  </div>
                </div>
                {repositoryError && <div className="inline-error"><AlertCircle size={16} />{repositoryError}<button onClick={() => setRepositoryError('')} aria-label="Dismiss error"><X size={14} /></button></div>}
                {repository.indexingLimited && <div className="index-notice"><ShieldCheck size={16} /> Indexing stopped at the safe repository size limit; excluded and larger files are not included.</div>}

                <div className="stats-grid">
                  <StatCard icon={GitBranch} label="CURRENT BRANCH" value={repository.branch || 'No branch'} detail={`${repository.branches?.length || 0} branches`} />
                  <StatCard icon={FileCode2} label="INDEXED FILES" value={repository.fileCount || 0} detail="Text files only" />
                  <StatCard icon={GitCommit} label="RECENT COMMITS" value={repository.commits?.length || 0} detail="Latest activity" />
                  <StatCard icon={repository.clean ? CheckCircle2 : AlertCircle} label="WORKING TREE" value={repository.clean ? 'Clean' : 'Changes'} detail={repository.clean ? 'All changes committed' : `${(repository.modified?.length || 0) + (repository.staged?.length || 0) + (repository.not_added?.length || 0)} pending changes`} />
                </div>

                <div className="analysis-grid">
                  <div className="analysis-column">
                    <article className="surface-card overview-card">
                      <div className="card-heading"><div><span className="card-kicker">PROJECT PROFILE</span><h2>Overview</h2></div><BookOpen size={18} /></div>
                      <div className="tag-row">
                        {(repository.languages || []).slice(0, 6).map(item => <span className="language-tag" key={item.name}>{item.name}</span>)}
                        {!repository.languages?.length && <span className="muted-text">Languages not detected</span>}
                      </div>
                      <div className="framework-row"><span>Frameworks</span><div>{(repository.frameworks || []).length ? repository.frameworks.map(item => <span className="framework-tag" key={item}>{item}</span>) : <span className="muted-text">No framework metadata found</span>}</div></div>
                      {repository.package && (
                        <div className="package-summary">
                          <div><span>Package</span><strong>{repository.package.name}{repository.package.version ? ` · v${repository.package.version}` : ''}</strong></div>
                          <div><span>Dependencies</span><strong>{(repository.package.dependencies || []).length + (repository.package.devDependencies || []).length}</strong></div>
                          <div><span>Scripts</span><strong>{(repository.package.scripts || []).slice(0, 4).join(' · ') || 'None'}</strong></div>
                        </div>
                      )}
                    </article>

                    <article className="surface-card commits-card">
                      <div className="card-heading"><div><span className="card-kicker">GIT ACTIVITY</span><h2>Recent commits</h2></div><GitCommit size={18} /></div>
                      {repository.commits?.length ? (
                        <div className="commit-list">
                          {repository.commits.slice(0, 7).map(commit => (
                            <div className="commit-row" key={commit.hash}>
                              <span className="commit-dot" />
                              <div><strong>{commit.message}</strong><span>{commit.author || 'Unknown author'} · {commit.date ? new Date(commit.date).toLocaleDateString() : 'Date unavailable'}</span></div>
                              <code>{commit.hash.slice(0, 7)}</code>
                            </div>
                          ))}
                        </div>
                      ) : <p className="empty-card">No commits found in this repository.</p>}
                    </article>

                    <article className="surface-card branches-card">
                      <div className="card-heading"><div><span className="card-kicker">BRANCHES</span><h2>Available branches</h2></div><GitBranch size={18} /></div>
                      {(repository.ahead || repository.behind) > 0 && (
                        <div className="sync-summary">
                          {repository.ahead > 0 && <span>{repository.ahead} ahead</span>}
                          {repository.behind > 0 && <span>{repository.behind} behind</span>}
                        </div>
                      )}
                      <div className="branch-list">
                        {(repository.branches || []).map(branch => (
                          <div className={`branch-row ${branch === repository.branch ? 'branch-current' : ''}`} key={branch}>
                            <GitBranch size={14} /><span>{branch.replace(/^remotes\/origin\//, '')}</span>
                            {branch === repository.branch && <span className="current-pill">CURRENT</span>}
                          </div>
                        ))}
                        {!repository.branches?.length && <p className="empty-card">No branches were found.</p>}
                      </div>
                    </article>
                    <article className="surface-card changes-card">
                      <div className="card-heading"><div><span className="card-kicker">WORKTREE</span><h2>File changes</h2></div><RefreshCw size={17} /></div>
                      {workingChanges.length ? (
                        <div className="change-list">
                          {workingChanges.slice(0, 30).map((change, index) => (
                            <div className="change-row" key={`${change.status}-${change.path}-${index}`}>
                              <span className={`change-state change-${change.status.toLowerCase()}`}>{change.status}</span>
                              <span title={change.path}>{change.path}</span>
                            </div>
                          ))}
                          {workingChanges.length > 30 && <span className="file-limit">Showing 30 of {workingChanges.length} changes</span>}
                        </div>
                      ) : <p className="empty-card">Working tree is clean. No staged, modified, deleted, or untracked files.</p>}
                    </article>
                  </div>

                  <div className="analysis-column">
                    <article className="surface-card explorer-card">
                      <div className="card-heading"><div><span className="card-kicker">SOURCE BROWSER</span><h2>Project files</h2></div><Search size={18} /></div>
                      <label className="file-search">
                        <Search size={14} />
                        <input value={fileQuery} onChange={event => setFileQuery(event.target.value)} placeholder="Search indexed files…" aria-label="Search indexed files" />
                      </label>
                      <div className="explorer-layout">
                        <div className="file-tree">
                          {visibleFiles.length ? visibleFiles.map(file => (
                            <button
                              className={`file-item ${selectedFile === file.path ? 'file-selected' : ''}`}
                              style={{ paddingLeft: `${12 + Math.min(file.depth, 4) * 13}px` }}
                              key={file.path}
                              onClick={() => openFile(file.path)}
                            >
                              {file.path.includes('/') ? <FileCode2 size={14} /> : <FileText size={14} />}
                              <span>{file.path.split('/').pop()}</span>
                            </button>
                          )) : <p className="empty-card">{fileQuery ? 'No indexed files match this search.' : 'No source files were indexed.'}</p>}
                          {fileGroups.length > visibleFiles.length && <span className="file-limit">Showing {visibleFiles.length} of {fileGroups.length} indexed files</span>}
                        </div>
                        <div className="file-preview">
                          {!selectedFile && <div className="preview-empty"><FileCode2 size={25} /><span>Choose a file to preview</span></div>}
                          {fileLoading && <div className="preview-empty"><Loader2 size={20} className="spin" /><span>Loading file…</span></div>}
                          {selectedFile && !fileLoading && fileContent && (
                            <>
                              <div className="preview-title"><span>{fileContent.path}</span><button onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(fileContent.content)
                                } catch {
                                  setRepositoryError('Clipboard access was denied by the browser.')
                                }
                              }} title="Copy file"><Copy size={14} /></button></div>
                              <pre className="file-code"><code>{fileContent.content}</code></pre>
                            </>
                          )}
                        </div>
                      </div>
                    </article>

                    <article className="surface-card readme-card">
                      <div className="card-heading"><div><span className="card-kicker">DOCUMENTATION</span><h2>README</h2></div><BookOpen size={18} /></div>
                      {repository.readme
                        ? <div className="readme-content"><MarkdownMessage content={repository.readme} /></div>
                        : <p className="empty-card">No README was found in the indexed files.</p>}
                    </article>

                    <button className="ask-repo-card" onClick={() => { setActiveView('chat'); setMessage(`Give me an overview of ${repository.name}, its architecture, and any areas I should examine.`) }}>
                      <span className="ask-repo-icon"><Sparkles size={18} /></span>
                      <span><strong>Ask GitMate about this repository</strong><small>Use indexed code and project metadata as context.</small></span>
                      <ArrowRight size={17} />
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="connect-empty">
                <div className="empty-mascot"><PenguinMark size={64} /></div>
                <div className="eyebrow">REPOSITORY INTELLIGENCE</div>
                <h1>Bring your code into focus.</h1>
                <p>Connect a GitHub repository or a local Git project to explore branches, recent commits, languages, dependencies, and source files.</p>
                <button className="primary-button" onClick={() => setRepoOpen(true)}><FolderGit2 size={16} /> Connect a repository</button>
              </div>
            )}
          </section>
        ) : (
          <section className={`chat-view ${messages.length ? 'chat-has-messages' : ''}`}>
            <div className="chat-scroll">
              {!messages.length ? (
                <div className="welcome">
                  <div className="welcome-mark"><PenguinMark size={62} /><span className="sparkle-badge"><Sparkles size={16} /></span></div>
                  <div className="eyebrow">INTELLIGENT GIT ASSISTANT</div>
                  <h1>Git workflows,<br /><span>simplified.</span></h1>
                  <p>Understand commands, untangle Git errors, and make confident changes. {repository ? 'GitMate can also answer questions using your connected repository.' : 'Connect a repository to give GitMate real project context.'}</p>
                  {!repository && <button className="welcome-connect" onClick={() => setRepoOpen(true)}><FolderGit2 size={15} /> Connect a repository <ArrowRight size={14} /></button>}
                  <div className="suggestion-grid">
                    {suggestions.map(({ icon: Icon, title, prompt }) => (
                      <button key={title} className="suggestion-card" onClick={() => sendMessage(prompt)} disabled={loading}>
                        <span className="suggestion-icon"><Icon size={17} /></span>
                        <strong>{title}</strong>
                        <ArrowRight size={14} className="suggestion-arrow" />
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="message-list-wrap">
                  <div className="conversation-context">
                    <span><MessageSquare size={14} /> {activeChat?.title || 'Conversation'}</span>
                    {repository && <button onClick={() => setActiveView('analysis')}><FolderGit2 size={13} /> {repoTitle}</button>}
                  </div>
                  {messages.map((msg, index) => (
                    <div className={`message-row ${msg.role === 'user' ? 'message-user' : 'message-assistant'}`} key={`${activeChatId}-${index}`}>
                      {msg.role === 'assistant' && <div className="assistant-avatar"><PenguinMark size={27} /></div>}
                      <div className={`message-bubble ${msg.role === 'user' ? 'user-bubble' : 'assistant-bubble'}`}>
                        {msg.role === 'assistant' ? <MarkdownMessage content={msg.content} /> : <p>{msg.content}</p>}
                      </div>
                    </div>
                  ))}
                  {loading && <div className="thinking-row"><div className="assistant-avatar"><PenguinMark size={27} /></div><div className="thinking-indicator"><span /><span /><span /> GitMate is thinking</div></div>}
                  {error && <div className="chat-error"><AlertCircle size={16} />{error}<button onClick={() => setError('')} aria-label="Dismiss error"><X size={14} /></button></div>}
                </div>
              )}
            </div>
            <div className="composer-wrap">
              {error && !messages.length && <div className="chat-error"><AlertCircle size={16} />{error}<button onClick={() => setError('')} aria-label="Dismiss error"><X size={14} /></button></div>}
              <div className="composer">
                <textarea
                  value={message}
                  onChange={event => setMessage(event.target.value)}
                  onKeyDown={event => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault()
                      sendMessage()
                    }
                  }}
                  placeholder="Ask GitMate about Git, a command, or an error…"
                  rows={2}
                  disabled={loading}
                />
                <div className="composer-bottom">
                  <span>{repository ? <><FolderGit2 size={13} /> Repository context on</> : <><Terminal size={13} /> Git expertise, no command execution</>} <i /> Shift + Enter for a new line</span>
                  <button className="send-button" onClick={() => sendMessage()} disabled={!message.trim() || loading} aria-label="Send message">
                    {loading ? <Loader2 className="spin" size={16} /> : <Send size={16} />}
                  </button>
                </div>
              </div>
              <p className="composer-note"><ShieldCheck size={12} /> Review every command before running it. Destructive commands need your explicit confirmation.</p>
            </div>
          </section>
        )}
      </main>

      {repoOpen && (
        <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !repoLoading) setRepoOpen(false) }}>
          <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="repo-modal-title">
            <div className="modal-header">
              <div className="modal-icon"><FolderGit2 size={19} /></div>
              <div><h2 id="repo-modal-title">Connect a repository</h2><p>Give GitMate a project to inspect and discuss.</p></div>
              <button className="icon-button modal-close" onClick={() => setRepoOpen(false)} disabled={repoLoading} aria-label="Close"><X size={18} /></button>
            </div>
            <div className="modal-tabs">
            <button className={repoMode === 'github' ? 'modal-tab-active' : ''} onClick={() => { setRepoMode('github'); setRepoError('') }}><GitBranch size={15} /> GitHub URL</button>
              <button className={repoMode === 'local' ? 'modal-tab-active' : ''} onClick={() => { setRepoMode('local'); setRepoError('') }}><Terminal size={15} /> Local path</button>
            </div>
            <form onSubmit={connectRepository}>
              {repoMode === 'github' ? (
                <>
                  <label htmlFor="github-url">GitHub repository URL</label>
                  <div className="input-with-icon"><GitBranch size={17} /><input id="github-url" value={githubUrl} onChange={event => setGithubUrl(event.target.value)} placeholder="https://github.com/owner/repository" autoFocus /></div>
                  <p className="field-hint">Public repositories work out of the box. Private repositories use the server’s GITHUB_TOKEN, if configured.</p>
                </>
              ) : (
                <>
                  <label htmlFor="repo-path">Path on the server running GitMate</label>
                  <div className="input-with-icon"><FolderGit2 size={17} /><input id="repo-path" value={repoPath} onChange={event => setRepoPath(event.target.value)} placeholder="C:\Users\you\Projects\my-repo" autoFocus /></div>
                  <p className="field-hint">Enter the absolute folder path of a Git repository on this machine. Paths are not sent to the AI service.</p>
                </>
              )}
              {repoError && <div className="modal-error"><AlertCircle size={15} />{repoError}</div>}
              {repoLoading && <div className="progress-note"><Loader2 size={15} className="spin" />{repoProgress}</div>}
              <button className="primary-button modal-submit" type="submit" disabled={repoLoading || !(repoMode === 'github' ? githubUrl.trim() : repoPath.trim())}>
                {repoLoading ? <Loader2 size={16} className="spin" /> : <ArrowRight size={16} />}
                {repoLoading ? 'Working…' : repoMode === 'github' ? 'Clone and analyze' : 'Connect and analyze'}
              </button>
            </form>
            {repository && (
              <div className="disconnect-row">
                <span>Connected: {repoTitle}</span>
                <button onClick={disconnectRepository} disabled={repoLoading}><XCircle size={14} /> Disconnect</button>
              </div>
            )}
            <div className="privacy-note"><ShieldCheck size={14} /><span>Secrets and generated folders are excluded. Repository files are treated as untrusted code context.</span></div>
          </section>
        </div>
      )}

      {settingsOpen && (
        <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setSettingsOpen(false) }}>
          <section className="modal-card settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title">
            <div className="modal-header">
              <div className="modal-icon"><Settings size={18} /></div>
              <div><h2 id="settings-title">Settings</h2><p>Your GitMate workspace preferences.</p></div>
              <button className="icon-button modal-close" onClick={() => setSettingsOpen(false)} aria-label="Close"><X size={18} /></button>
            </div>
            <div className="settings-section">
              <span className="card-kicker">AI CONNECTION</span>
              <div className="settings-value"><span>OpenAI-compatible service</span><span className={`settings-pill ${apiOnline && aiConfigured ? 'pill-online' : ''}`}><i className={apiOnline && aiConfigured ? 'status-online' : 'status-offline'} />{apiOnline === false ? 'Backend unavailable' : aiConfigured === false ? 'Not configured' : apiOnline && aiConfigured ? 'Connected' : 'Checking'}</span></div>
              <p>Provider, API key, and model are configured on the backend. Secrets are never stored in this browser.</p>
            </div>
            <div className="settings-section">
              <span className="card-kicker">CONNECTED REPOSITORY</span>
              <div className="settings-value"><span>{repoTitle || 'None connected'}</span>{repository && <button className="text-button" onClick={() => { setSettingsOpen(false); setRepoOpen(true) }}>Manage</button>}</div>
              <p>Conversation history and the current repository selection are saved locally in this browser.</p>
            </div>
            <div className="settings-section settings-danger">
              <span className="card-kicker">DATA MANAGEMENT</span>
              {!confirmClear ? (
                <button className="danger-link" onClick={() => setConfirmClear(true)}><Trash2 size={15} /> Clear conversation history</button>
              ) : (
                <div className="confirm-clear"><p>Delete all {chats.length} locally saved conversations?</p><div><button onClick={clearHistory}>Delete all</button><button onClick={() => setConfirmClear(false)}>Cancel</button></div></div>
              )}
            </div>
            <button className="primary-button modal-submit" onClick={() => setSettingsOpen(false)}>Done</button>
          </section>
        </div>
      )}
    </div>
  )
}

export default App
