"use client";

import Link from "next/link";

function CopyButton({ text }: { text: string }) {
  return (
    <button
      onClick={() => navigator.clipboard.writeText(text)}
      className="absolute top-2 right-2 px-2 py-0.5 text-[10px] uppercase tracking-wider rounded border border-zinc-700 bg-zinc-800 text-zinc-300 hover:text-white transition-colors font-mono"
    >
      Copy
    </button>
  );
}

function CodeBlock({ code, noCopy }: { code: string; noCopy?: boolean }) {
  return (
    <div className="relative">
      {!noCopy && <CopyButton text={code} />}
      <pre className="text-xs bg-zinc-950 border border-zinc-800 rounded-lg p-4 overflow-x-auto leading-relaxed font-mono text-zinc-300">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-base font-semibold mt-10 mb-4 pb-2 border-b border-zinc-800 text-zinc-100 font-mono flex items-center gap-2">
      <span className="w-2 h-2 rounded-full bg-emerald-400" />
      {children}
    </h2>
  );
}

function EndpointCard({
  method,
  path,
  description,
  authRequired,
  children,
}: {
  method: string;
  path: string;
  description: string;
  authRequired?: boolean;
  children?: React.ReactNode;
}) {
  const methodColor =
    method === "GET"
      ? "text-emerald-400 bg-emerald-950/60 border border-emerald-900/60"
      : "text-blue-400 bg-blue-950/60 border border-blue-900/60";

  return (
    <div className="border border-zinc-800 rounded-lg mb-6 overflow-hidden bg-zinc-950">
      <div className="flex items-center gap-3 px-4 py-3 bg-zinc-900/60 border-b border-zinc-800">
        <span className={`px-2 py-0.5 text-[10px] font-mono font-bold rounded ${methodColor}`}>
          {method}
        </span>
        <code className="text-sm font-mono text-zinc-200">{path}</code>
        {authRequired && (
          <span className="ml-auto text-[10px] uppercase tracking-wider text-amber-400 bg-amber-950/40 border border-amber-900/60 px-2 py-0.5 rounded font-mono">
            Requires x-api-key
          </span>
        )}
      </div>
      <div className="px-4 py-3 space-y-3">
        <p className="text-sm text-zinc-400 leading-relaxed">{description}</p>
        {children}
      </div>
    </div>
  );
}

export default function DocsPage() {
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-200 font-sans">
      {/* ── Header ─────────────────────────────────────────── */}
      <header className="border-b border-zinc-800 bg-zinc-950 px-4 sm:px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2 sm:gap-3">
          <Link href="/" className="flex items-center gap-2">
            <div className="w-7 h-7 rounded bg-zinc-100 flex items-center justify-center">
              <span className="text-zinc-950 font-bold text-xs font-mono">&lt;/&gt;</span>
            </div>
            <span className="text-sm sm:text-base font-semibold tracking-tight text-zinc-100">CodeLens</span>
          </Link>
          <span className="text-zinc-500 font-mono text-xs hidden sm:inline">/ API Documentation</span>
        </div>
        <Link
          href="/"
          className="px-2.5 sm:px-3 py-1 text-xs font-mono font-medium rounded border border-zinc-800 bg-zinc-900 text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors"
        >
          ← Back
        </Link>
      </header>

      {/* ── Content ────────────────────────────────────────── */}
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <h1 className="text-2xl font-bold mb-2 tracking-tight text-white font-mono">
          CodeLens API Reference
        </h1>
        <p className="text-sm text-zinc-400 mb-6 leading-relaxed">
          Universal code explanation and learning engine. Compatible with Google Gemini, Groq, xAI, OpenRouter, OpenAI, and any custom OpenAI-compatible endpoint.
        </p>

        {/* ── Universal Provider Detection ───────────────────── */}
        <SectionTitle>Universal BYOK & Provider Auto-Detection</SectionTitle>
        <p className="text-sm text-zinc-400 mb-3 leading-relaxed">
          CodeLens automatically identifies the AI provider from your API key prefix:
        </p>
        <div className="border border-zinc-800 rounded-lg overflow-x-auto mb-6 text-xs font-mono">
          <table className="w-full">
            <thead>
              <tr className="border-b border-zinc-800 bg-zinc-900/60 text-zinc-400">
                <th className="text-left px-4 py-2 font-medium">Key Prefix</th>
                <th className="text-left px-4 py-2 font-medium">Provider</th>
                <th className="text-left px-4 py-2 font-medium">Default Endpoint</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80 text-zinc-300">
              <tr>
                <td className="px-4 py-2 text-emerald-400">AIza... / AQ....</td>
                <td className="px-4 py-2">Google Gemini</td>
                <td className="px-4 py-2 text-zinc-500">Google GenAI SDK</td>
              </tr>
              <tr>
                <td className="px-4 py-2 text-amber-400">gsk_...</td>
                <td className="px-4 py-2">Groq</td>
                <td className="px-4 py-2 text-zinc-500">https://api.groq.com/openai/v1</td>
              </tr>
              <tr>
                <td className="px-4 py-2 text-zinc-200">xai-...</td>
                <td className="px-4 py-2">xAI Grok</td>
                <td className="px-4 py-2 text-zinc-500">https://api.x.ai/v1</td>
              </tr>
              <tr>
                <td className="px-4 py-2 text-indigo-400">sk-or-...</td>
                <td className="px-4 py-2">OpenRouter</td>
                <td className="px-4 py-2 text-zinc-500">https://openrouter.ai/api/v1</td>
              </tr>
              <tr>
                <td className="px-4 py-2 text-lime-400">nvapi-...</td>
                <td className="px-4 py-2">NVIDIA NIM</td>
                <td className="px-4 py-2 text-zinc-500">https://integrate.api.nvidia.com/v1</td>
              </tr>
              <tr>
                <td className="px-4 py-2 text-teal-400">sk-...</td>
                <td className="px-4 py-2">OpenAI</td>
                <td className="px-4 py-2 text-zinc-500">https://api.openai.com/v1</td>
              </tr>
              <tr>
                <td className="px-4 py-2 text-purple-400">Any key + Base URL</td>
                <td className="px-4 py-2">Custom OpenAI-compatible</td>
                <td className="px-4 py-2 text-zinc-500">Your custom base URL (e.g. Ollama/vLLM)</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* ── Authentication ─────────────────────────────────── */}
        <SectionTitle>Client Authentication</SectionTitle>
        <p className="text-sm text-zinc-400 mb-3 leading-relaxed">
          All external <code className="text-xs font-mono bg-zinc-900 px-1.5 py-0.5 rounded border border-zinc-800">/api/v1/*</code> routes require an{" "}
          <code className="text-xs font-mono bg-zinc-900 px-1.5 py-0.5 rounded border border-zinc-800 text-zinc-200">x-api-key</code> header validated against the server&apos;s configured keys.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4 font-mono">
          <div className="border border-zinc-800 bg-zinc-900/40 rounded-lg p-3">
            <div className="text-xs text-amber-400 mb-1">401 Unauthorized</div>
            <div className="text-xs text-zinc-500 font-sans">Missing <code>x-api-key</code> header</div>
          </div>
          <div className="border border-zinc-800 bg-zinc-900/40 rounded-lg p-3">
            <div className="text-xs text-red-400 mb-1">403 Forbidden</div>
            <div className="text-xs text-zinc-500 font-sans">Invalid or unrecognized API key</div>
          </div>
        </div>

        {/* ── Endpoints ──────────────────────────────────────── */}
        <SectionTitle>API Endpoints</SectionTitle>

        {/* Health */}
        <EndpointCard
          method="GET"
          path="/api/v1/health"
          description="Health check endpoint. Confirms service availability and reports server time."
          authRequired
        >
          <h4 className="text-xs uppercase tracking-wider text-zinc-400 font-mono">Response (200 OK)</h4>
          <CodeBlock
            code={`{
  "status": "ok",
  "timestamp": "2026-11-28T22:00:00.000Z",
  "service": "CodeLens API"
}`}
          />
          <h4 className="text-xs uppercase tracking-wider text-zinc-400 font-mono mt-3">cURL</h4>
          <CodeBlock
            code={`curl -X GET http://localhost:3000/api/v1/health \\
  -H "x-api-key: dev-key-123"`}
          />
        </EndpointCard>

        {/* Explain */}
        <EndpointCard
          method="POST"
          path="/api/v1/explain"
          description="Explain a code snippet using the selected AI provider. BYOK supported via request body or headers (x-provider-api-key, x-gemini-api-key)."
          authRequired
        >
          <h4 className="text-xs uppercase tracking-wider text-zinc-400 font-mono">Request Body</h4>
          <CodeBlock
            code={`{
  "code": "def quick_sort(arr): return arr if len(arr) <= 1 else ...",
  "language": "Python",
  "level": "Intermediate",       // "Beginner" | "Intermediate" | "Deep Dive"
  "model": "llama-3.3-70b-versatile", // optional
  "apiKey": "gsk_...",           // optional BYOK (or use x-provider-api-key)
  "baseUrl": "https://...",      // optional custom endpoint
  "webhookUrl": "https://..."    // optional outbound webhook
}`}
          />
          <h4 className="text-xs uppercase tracking-wider text-zinc-400 font-mono mt-3">Response (200 OK)</h4>
          <CodeBlock
            code={`{
  "summary": "Implements the QuickSort algorithm recursively...",
  "lineByLine": [
    {
      "lines": "Line 1",
      "codeSnippet": "def quick_sort(arr):",
      "explanation": "Defines the quick_sort function accepting a list."
    }
  ],
  "complexity": {
    "time": "O(n log n)",
    "space": "O(log n)",
    "explanation": "Average case is O(n log n), worst case O(n^2) on sorted input."
  },
  "keyConcepts": [
    { "concept": "Divide and Conquer", "description": "Breaking array into subproblems." }
  ],
  "improvements": [
    "Use median-of-three pivot selection to prevent worst-case O(n^2)."
  ],
  "webhook": {
    "delivered": true,
    "statusCode": 200
  }
}`}
          />
          <h4 className="text-xs uppercase tracking-wider text-zinc-400 font-mono mt-3">cURL (Groq BYOK Example)</h4>
          <CodeBlock
            code={`curl -X POST http://localhost:3000/api/v1/explain \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: dev-key-123" \\
  -H "x-provider-api-key: gsk_your_groq_key" \\
  -d '{
    "code": "const add = (a, b) => a + b;",
    "language": "TypeScript",
    "level": "Beginner"
  }'`}
          />
        </EndpointCard>

        {/* Models Route */}
        <EndpointCard
          method="POST"
          path="/api/models"
          description="Lists usable text/code generation models for the detected provider, with strict filtering to remove embeddings, vision-only, audio, and deprecated models."
        >
          <h4 className="text-xs uppercase tracking-wider text-zinc-400 font-mono">Request Body</h4>
          <CodeBlock
            code={`{
  "apiKey": "AIza...",   // optional BYOK
  "baseUrl": "https://..." // optional custom base URL
}`}
          />
          <h4 className="text-xs uppercase tracking-wider text-zinc-400 font-mono mt-3">Response (200 OK)</h4>
          <CodeBlock
            code={`{
  "provider": "Groq",
  "models": [
    { "id": "llama-3.3-70b-versatile", "displayName": "llama-3.3-70b-versatile" },
    { "id": "llama-3.1-8b-instant", "displayName": "llama-3.1-8b-instant" }
  ]
}`}
          />
        </EndpointCard>

        {/* Webhooks Test */}
        <EndpointCard
          method="POST"
          path="/api/v1/webhooks/test"
          description="Dispatches a signed test webhook event to verify end-to-end receipt."
          authRequired
        >
          <h4 className="text-xs uppercase tracking-wider text-zinc-400 font-mono">cURL</h4>
          <CodeBlock
            code={`curl -X POST http://localhost:3000/api/v1/webhooks/test \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: dev-key-123" \\
  -d '{"webhookUrl": "https://webhook.site/your-uuid"}'`}
          />
        </EndpointCard>

        {/* ── Webhook Signature ──────────────────────────────── */}
        <SectionTitle>Webhook Payload & HMAC Signature</SectionTitle>
        <p className="text-sm text-zinc-400 mb-3 leading-relaxed">
          Outbound webhooks include the <code className="text-xs font-mono bg-zinc-900 px-1.5 py-0.5 rounded border border-zinc-800 text-zinc-200">x-codelens-signature</code> header containing the HMAC-SHA256 signature calculated from the body using your server&apos;s <code className="text-xs font-mono bg-zinc-900 px-1.5 py-0.5 rounded border border-zinc-800">WEBHOOK_SECRET</code>.
        </p>
        <CodeBlock
          code={`{
  "event": "code.explained",
  "timestamp": "2026-11-28T22:00:00.000Z",
  "status": "completed",
  "data": { ...explanation }
}`}
        />

        <div className="mt-12 mb-8 text-center text-xs text-zinc-600 font-mono">
          CodeLens Production API — Next.js App Router
        </div>
      </main>
    </div>
  );
}
