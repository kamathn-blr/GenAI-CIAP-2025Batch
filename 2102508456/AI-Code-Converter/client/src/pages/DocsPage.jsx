import React, { useState } from 'react';
import { FiBook, FiCode, FiKey, FiZap, FiGitBranch, FiCheck, FiCopy, FiAlertCircle } from 'react-icons/fi';

const API_BASE = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5000';

function CodeBlock({ code, lang = 'json' }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="relative group">
      <pre className="bg-slate-800/80 border border-slate-700/50 rounded-lg p-4 text-xs font-mono text-slate-300 overflow-x-auto leading-relaxed">
        <code>{code}</code>
      </pre>
      <button
        onClick={handleCopy}
        className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity btn-ghost p-1.5 text-xs"
        title="Copy"
      >
        {copied ? <FiCheck size={12} className="text-emerald-400" /> : <FiCopy size={12} />}
      </button>
    </div>
  );
}

function Badge({ text, color = 'green' }) {
  const colors = {
    green: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/20',
    blue: 'bg-blue-500/15 text-blue-400 border-blue-500/20',
    orange: 'bg-orange-500/15 text-orange-400 border-orange-500/20',
    red: 'bg-red-500/15 text-red-400 border-red-500/20',
    purple: 'bg-purple-500/15 text-purple-400 border-purple-500/20',
  };
  return (
    <span className={`lang-badge border ${colors[color]}`}>{text}</span>
  );
}

function EndpointCard({ method, path, description, reqBody, resBody, authRequired, statusCodes }) {
  const methodColors = { POST: 'bg-blue-600', GET: 'bg-emerald-600', DELETE: 'bg-red-600' };
  return (
    <div className="card mb-6 overflow-hidden">
      <div className="panel-header">
        <div className="flex items-center gap-3 flex-wrap">
          <span className={`${methodColors[method] || 'bg-slate-600'} text-white text-xs font-bold px-2.5 py-1 rounded-md tracking-wider`}>
            {method}
          </span>
          <code className="text-indigo-300 font-mono text-sm">{path}</code>
          {authRequired && <Badge text="Auth Optional" color="orange" />}
        </div>
      </div>
      <div className="p-5 space-y-4">
        <p className="text-slate-400 text-sm">{description}</p>

        {reqBody && (
          <div>
            <h4 className="text-slate-300 text-xs font-semibold uppercase tracking-wider mb-2">Request Body</h4>
            <CodeBlock code={reqBody} />
          </div>
        )}

        {resBody && (
          <div>
            <h4 className="text-slate-300 text-xs font-semibold uppercase tracking-wider mb-2">Response</h4>
            <CodeBlock code={resBody} />
          </div>
        )}

        {statusCodes && (
          <div>
            <h4 className="text-slate-300 text-xs font-semibold uppercase tracking-wider mb-2">Status Codes</h4>
            <div className="flex flex-wrap gap-2">
              {statusCodes.map(({ code, desc }) => (
                <span key={code} className="text-xs bg-slate-800/60 border border-slate-700/50 rounded px-2 py-1 text-slate-300 font-mono">
                  <span className="text-indigo-300">{code}</span> — {desc}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function DocsPage() {
  const [activeSection, setActiveSection] = useState('overview');

  const sections = [
    { id: 'overview', label: 'Overview', icon: <FiBook size={14} /> },
    { id: 'authentication', label: 'Authentication', icon: <FiKey size={14} /> },
    { id: 'convert', label: 'Convert API', icon: <FiCode size={14} /> },
    { id: 'explain', label: 'Explain & Optimize', icon: <FiZap size={14} /> },
    { id: 'history', label: 'History API', icon: <FiGitBranch size={14} /> },
    { id: 'webhooks', label: 'Webhooks', icon: <FiGitBranch size={14} /> },
    { id: 'errors', label: 'Error Codes', icon: <FiAlertCircle size={14} /> },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="mb-8">
        <h1 className="text-3xl font-extrabold text-white mb-2">API Documentation</h1>
        <p className="text-slate-400">Complete reference for the AI Code Converter REST API v1.0</p>
      </div>

      <div className="flex flex-col lg:flex-row gap-6">
        {/* Sidebar */}
        <aside className="lg:w-52 flex-shrink-0">
          <nav className="card p-3 space-y-1 lg:sticky lg:top-20">
            {sections.map((s) => (
              <button
                key={s.id}
                onClick={() => setActiveSection(s.id)}
                className={`flex items-center gap-2 w-full text-left px-3 py-2 rounded-lg text-sm transition-all ${
                  activeSection === s.id
                    ? 'bg-indigo-600/20 text-indigo-400 font-medium'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`}
              >
                {s.icon}
                {s.label}
              </button>
            ))}
          </nav>
        </aside>

        {/* Content */}
        <main className="flex-1 min-w-0">
          {activeSection === 'overview' && (
            <div className="space-y-6">
              <SectionHeader title="Overview" />
              <div className="card p-6 space-y-4">
                <p className="text-slate-300 text-sm leading-relaxed">
                  The <strong className="text-white">AI Code Converter API</strong> provides programmatic access to bidirectional, AI-powered code translation between <span className="text-orange-400">Java</span> and <span className="text-blue-400">Python</span> using Google Gemini. It supports code explanation, optimization, conversion history, webhooks, and external API key authentication.
                </p>
                <div>
                  <h3 className="text-slate-200 font-semibold text-sm mb-3">Base URL</h3>
                  <CodeBlock code={`https://your-app.vercel.app/api\n# Local development:\nhttp://localhost:5000/api`} />
                </div>
                <div>
                  <h3 className="text-slate-200 font-semibold text-sm mb-2">Available Endpoints</h3>
                  <div className="space-y-1.5 text-sm">
                    {[
                      ['POST', '/api/convert', 'Convert Java/Python code with Gemini AI'],
                      ['POST', '/api/explain', 'Explain code in simple English'],
                      ['POST', '/api/optimize', 'AI-optimize code for performance'],
                      ['GET', '/api/history', 'Retrieve conversion history'],
                      ['DELETE', '/api/history', 'Clear conversion history'],
                      ['POST', '/api/webhooks/register', 'Register a webhook URL'],
                      ['GET', '/api/webhooks', 'List registered webhooks'],
                      ['GET', '/api/webhooks/logs', 'View recent webhook delivery logs'],
                      ['GET', '/api/auth/session', 'Issue signed HttpOnly Web UI session'],
                      ['POST', '/api/auth/keys', 'Generate an external API key (API Key required)'],
                      ['GET', '/api/auth/keys', 'List API key metadata (API Key required)'],
                      ['GET', '/api/health', 'Check server health & AI status'],
                    ].map(([method, path, desc]) => (
                      <div key={path + method} className="flex items-center gap-3 py-1.5 border-b border-slate-800/60">
                        <span className={`text-xs font-bold px-2 py-0.5 rounded ${method === 'POST' ? 'bg-blue-600/80' : method === 'GET' ? 'bg-emerald-600/80' : 'bg-red-600/80'} text-white`}>{method}</span>
                        <code className="text-indigo-300 font-mono text-xs">{path}</code>
                        <span className="text-slate-500 text-xs">{desc}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'authentication' && (
            <div className="space-y-6">
              <SectionHeader title="Authentication" />
              <div className="card p-6 space-y-4">
                <p className="text-slate-300 text-sm">
                  The web application&apos;s frontend uses a short-lived, HMAC-SHA256 signed <code className="bg-slate-800 px-1 rounded">HttpOnly</code> session cookie issued by <code className="bg-slate-800 px-1 rounded">GET /api/auth/session</code> to allowlisted browser origins. External API consumers and key-management endpoints (<code className="bg-slate-800 px-1 rounded">/api/auth/keys</code>) must authenticate using Bearer or <code className="bg-slate-800 px-1 rounded">X-API-Key</code> keys.
                </p>
                <div>
                  <h3 className="text-slate-200 font-semibold text-sm mb-2">Generate an API Key (Requires Existing API Key)</h3>
                  <CodeBlock code={`POST /api/auth/keys\nAuthorization: Bearer <EXISTING_OR_DEFAULT_API_KEY>\nContent-Type: application/json\n\n{ "name": "My Integration" }`} />
                  <CodeBlock code={JSON.stringify({ success: true, message: "Store this API key securely. It will NOT be shown again.", apiKey: "acc_live_abc123def456...", keyId: "key_17...", name: "My Integration" }, null, 2)} />
                </div>
                <div>
                  <h3 className="text-slate-200 font-semibold text-sm mb-2">Using Your API Key</h3>
                  <CodeBlock code={`# Option 1: Authorization Bearer header (Recommended)\ncurl -X POST /api/convert \\\n  -H "Authorization: Bearer acc_live_your_api_key_here" \\\n  -H "Content-Type: application/json" \\\n  -d '{"sourceCode":"...","sourceLang":"java","targetLang":"python"}'\n\n# Option 2: X-API-Key header\ncurl -X POST /api/convert \\\n  -H "X-API-Key: acc_live_your_api_key_here" \\\n  -H "Content-Type: application/json"`} />
                </div>
                <div className="alert-info">
                  <FiKey size={16} />
                  <span>API keys are stored as SHA-256 hashes and never exposed in plaintext after creation. The default dev key is configured in your <code className="bg-indigo-900/40 px-1 rounded">.env</code> file.</span>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'convert' && (
            <div className="space-y-4">
              <SectionHeader title="Convert API" />
              <EndpointCard
                method="POST"
                path="/api/convert"
                description="Convert Java source code to Python, or Python source code to Java using Google Gemini AI. Preserves functionality, variable semantics, and idiomatic patterns."
                authRequired
                reqBody={JSON.stringify({
                  sourceCode: "public class Hello { public static void main(String[] args) { System.out.println(\"Hello World\"); } }",
                  sourceLang: "java",
                  targetLang: "python",
                  webhookUrl: "https://your-app.com/webhook" // optional
                }, null, 2)}
                resBody={JSON.stringify({
                  success: true,
                  conversionId: "conv_1748000000_ab12",
                  sourceLang: "java",
                  targetLang: "python",
                  convertedCode: "def main():\n    print(\"Hello World\")\n\nif __name__ == \"__main__\":\n    main()",
                  modelUsed: "gemini-2.5-flash",
                  timestamp: "2026-11-18T12:00:00.000Z"
                }, null, 2)}
                statusCodes={[
                  { code: 200, desc: 'Conversion successful' },
                  { code: 400, desc: 'Invalid input, same language, or empty code' },
                  { code: 401, desc: 'Invalid or missing API key' },
                  { code: 429, desc: 'AI rate limit or quota exceeded' },
                  { code: 503, desc: 'Gemini API not configured' },
                ]}
              />
            </div>
          )}

          {activeSection === 'explain' && (
            <div className="space-y-4">
              <SectionHeader title="Explain & Optimize" />
              <EndpointCard
                method="POST"
                path="/api/explain"
                description="Generate a structured, easy-to-understand plain English explanation of code including purpose, step-by-step logic, language features, and complexity analysis."
                authRequired
                reqBody={JSON.stringify({ code: "def fibonacci(n):\n    ...", language: "python" }, null, 2)}
                resBody={JSON.stringify({ success: true, explanation: "## High-Level Purpose\nThis function calculates...", language: "python", timestamp: "2026-11-18T12:00:00.000Z" }, null, 2)}
                statusCodes={[{ code: 200, desc: 'Explanation generated' }, { code: 400, desc: 'Missing code or language' }]}
              />
              <EndpointCard
                method="POST"
                path="/api/optimize"
                description="Analyze and return an optimized version of code with improved performance, memory efficiency, and idiomatic patterns while strictly preserving all original functionality."
                authRequired
                reqBody={JSON.stringify({ code: "def bubble_sort(arr):\n    ...", language: "python" }, null, 2)}
                resBody={JSON.stringify({ success: true, optimizedCode: "def bubble_sort(arr):\n    # optimized version...", analysis: "### IMPROVEMENTS\n- Reduced comparisons by...", language: "python" }, null, 2)}
                statusCodes={[{ code: 200, desc: 'Optimization successful' }, { code: 400, desc: 'Missing code or language' }]}
              />
            </div>
          )}

          {activeSection === 'history' && (
            <div className="space-y-4">
              <SectionHeader title="History API" />
              <EndpointCard
                method="GET"
                path="/api/history"
                description="Retrieve a list of past code conversions sorted by most recent. Optionally limit the number returned with the ?limit query parameter."
                authRequired
                reqBody={null}
                resBody={JSON.stringify({ success: true, count: 2, history: [{ id: "conv_1748000000_ab12", sourceLang: "java", targetLang: "python", sourceCode: "...", convertedCode: "...", createdAt: "2026-11-18T12:00:00.000Z" }] }, null, 2)}
                statusCodes={[{ code: 200, desc: 'History retrieved' }]}
              />
              <EndpointCard
                method="DELETE"
                path="/api/history"
                description="Permanently delete all conversion history records from memory or MongoDB."
                authRequired
                reqBody={null}
                resBody={JSON.stringify({ success: true, message: "Conversion history cleared." }, null, 2)}
                statusCodes={[{ code: 200, desc: 'History cleared' }]}
              />
            </div>
          )}

          {activeSection === 'webhooks' && (
            <div className="space-y-6">
              <SectionHeader title="Webhooks" />
              <div className="card p-6 space-y-4">
                <p className="text-slate-300 text-sm leading-relaxed">
                  Register HTTPS endpoints to receive real-time <code className="text-indigo-300 font-mono">conversion.completed</code> event payloads. Webhooks are signed with HMAC-SHA256 for verification.
                </p>
                <div>
                  <h3 className="text-slate-200 font-semibold text-sm mb-2">Register a Webhook</h3>
                  <CodeBlock code={`POST /api/webhooks/register\nContent-Type: application/json\n\n{\n  "url": "https://your-server.com/webhook",\n  "secret": "optional-custom-secret",\n  "eventTypes": ["conversion.completed"]\n}`} />
                </div>
                <div>
                  <h3 className="text-slate-200 font-semibold text-sm mb-2">Webhook Payload</h3>
                  <CodeBlock code={JSON.stringify({
                    event: "conversion.completed",
                    timestamp: "2026-11-18T12:00:00.000Z",
                    data: { conversionId: "conv_1748000000_ab12", sourceLang: "java", targetLang: "python", charCount: 345, success: true }
                  }, null, 2)} />
                </div>
                <div>
                  <h3 className="text-slate-200 font-semibold text-sm mb-2">Verifying Signatures (Node.js)</h3>
                  <CodeBlock code={`const crypto = require('crypto');\n\nfunction verifyWebhook(payload, signature, secret) {\n  const expected = 'sha256=' +\n    crypto.createHmac('sha256', secret)\n      .update(payload)\n      .digest('hex');\n  return crypto.timingSafeEqual(\n    Buffer.from(signature), Buffer.from(expected)\n  );\n}`} />
                </div>
                <div className="alert-info">
                  <FiAlertCircle size={16} />
                  <span>Webhook URLs must be publicly reachable HTTPS endpoints. Localhost, private IPs (10.x, 192.168.x, 172.16-31.x), and cloud metadata addresses are blocked for security.</span>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'errors' && (
            <div className="space-y-6">
              <SectionHeader title="Error Codes" />
              <div className="card overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-800 bg-slate-800/40">
                      <th className="text-left text-slate-400 font-semibold px-5 py-3 text-xs uppercase tracking-wider">HTTP Status</th>
                      <th className="text-left text-slate-400 font-semibold px-5 py-3 text-xs uppercase tracking-wider">Error Code</th>
                      <th className="text-left text-slate-400 font-semibold px-5 py-3 text-xs uppercase tracking-wider">Description</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {[
                      ['400', 'INVALID_INPUT', 'Request body is missing required fields or contains invalid data'],
                      ['400', 'MISSING_LANGUAGE', 'sourceLang or targetLang field is missing'],
                      ['400', 'SAME_LANGUAGE', 'sourceLang and targetLang cannot be the same'],
                      ['400', 'UNSUPPORTED_LANGUAGE', 'Only "java" and "python" are supported'],
                      ['400', 'CODE_TOO_LARGE', 'Source code exceeds 50,000 characters limit'],
                      ['401', 'AUTH_KEY_REQUIRED', 'No API key provided in Authorization or X-API-Key header'],
                      ['401', 'AUTH_KEY_INVALID', 'The provided API key is invalid, expired, or revoked'],
                      ['429', 'RATE_LIMIT_EXCEEDED', 'Too many API requests in the time window'],
                      ['429', 'AI_RATE_LIMIT_EXCEEDED', 'Too many AI conversion requests (max 15/minute)'],
                      ['503', 'GEMINI_NOT_CONFIGURED', 'Server GEMINI_API_KEY is missing or invalid'],
                      ['500', 'INTERNAL_ERROR', 'An unexpected server error occurred'],
                    ].map(([status, code, desc]) => (
                      <tr key={code} className="hover:bg-slate-800/30 transition-colors">
                        <td className="px-5 py-3"><span className={`font-mono text-xs font-bold ${status.startsWith('4') ? 'text-red-400' : status.startsWith('5') ? 'text-orange-400' : 'text-emerald-400'}`}>{status}</span></td>
                        <td className="px-5 py-3"><code className="text-indigo-300 font-mono text-xs">{code}</code></td>
                        <td className="px-5 py-3 text-slate-400 text-xs">{desc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="card p-5">
                <h3 className="text-slate-200 font-semibold text-sm mb-3">Error Response Format</h3>
                <CodeBlock code={JSON.stringify({ success: false, error: "Human-readable error message.", code: "ERROR_CODE_CONSTANT" }, null, 2)} />
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

function SectionHeader({ title }) {
  return (
    <div className="mb-5">
      <h2 className="text-xl font-bold text-white">{title}</h2>
      <div className="h-0.5 w-12 bg-indigo-500 rounded-full mt-2"></div>
    </div>
  );
}
