import Link from "next/link";

const ENDPOINTS = [
  {
    method: "POST",
    path: "/api/v1/analyze",
    summary: "Extract important topics (1–10) from study notes.",
    curl: `curl -X POST http://localhost:3000/api/v1/analyze \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: pgk_live_your_key" \\
  -d '{"notes": "Photosynthesis converts light energy into chemical energy..."}'`,
    response: `{
  "success": true,
  "data": {
    "topics": [
      { "topic": "Light-dependent reactions", "importance": 9 }
    ]
  },
  "error": null
}`,
  },
  {
    method: "POST",
    path: "/api/v1/papers",
    summary: "Generate and save a new question paper (returns 201).",
    curl: `curl -X POST http://localhost:3000/api/v1/papers \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: pgk_live_your_key" \\
  -d '{
    "notes": "Photosynthesis converts light energy...",
    "config": {
      "totalMarks": 30,
      "difficulty": "medium",
      "distribution": [
        { "marks": 3, "count": 5 },
        { "marks": 5, "count": 3 }
      ]
    }
  }'`,
    response: `{
  "success": true,
  "data": {
    "paper": {
      "id": "uuid",
      "title": "Photosynthesis — Question Paper",
      "topics": [...],
      "questions": [...],
      "config": { "totalMarks": 30, "difficulty": "medium", "mcqCount": 5, "shortCount": 3, "longCount": 1 },
      "created_at": "2026-11-29T06:00:00Z"
    }
  },
  "error": null
}`,
  },
  {
    method: "GET",
    path: "/api/v1/papers",
    summary: "List all generated papers.",
    curl: `curl http://localhost:3000/api/v1/papers \\
  -H "x-api-key: pgk_live_your_key"`,
    response: `{
  "success": true,
  "data": { "papers": [...] },
  "error": null
}`,
  },
  {
    method: "GET",
    path: "/api/v1/papers/:id",
    summary: "Fetch a single paper by ID.",
    curl: `curl http://localhost:3000/api/v1/papers/<id> \\
  -H "x-api-key: pgk_live_your_key"`,
    response: `{
  "success": true,
  "data": { "paper": { ... } },
  "error": null
}`,
  },
  {
    method: "GET",
    path: "/api/v1/papers/:id/pdf",
    summary: "Download the exam paper as a PDF (?answers=true for Answer Key).",
    curl: `curl -o paper.pdf "http://localhost:3000/api/v1/papers/<id>/pdf?answers=true" \\
  -H "x-api-key: pgk_live_your_key"`,
    response: `Binary application/pdf stream`,
  },
  {
    method: "DELETE",
    path: "/api/v1/papers/:id",
    summary: "Delete a paper and trigger paper.deleted webhooks.",
    curl: `curl -X DELETE http://localhost:3000/api/v1/papers/<id> \\
  -H "x-api-key: pgk_live_your_key"`,
    response: `{
  "success": true,
  "data": { "deleted": true, "id": "<id>" },
  "error": null
}`,
  },
  {
    method: "POST",
    path: "/api/v1/webhooks",
    summary: "Register a webhook URL for paper.generated / paper.deleted.",
    curl: `curl -X POST http://localhost:3000/api/v1/webhooks \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: pgk_live_your_key" \\
  -d '{"url": "https://example.com/hook", "events": ["paper.generated", "paper.deleted"]}'`,
    response: `{
  "success": true,
  "data": {
    "webhook": { "id": "uuid", "url": "https://example.com/hook", "secret": "whsec_...", "events": ["paper.generated", "paper.deleted"] }
  },
  "error": null
}`,
  },
  {
    method: "POST",
    path: "/api/v1/webhooks/test",
    summary: "Send a sample paper.generated webhook event.",
    curl: `curl -X POST http://localhost:3000/api/v1/webhooks/test \\
  -H "x-api-key: pgk_live_your_key"`,
    response: `{
  "success": true,
  "data": { "sent": 1, "results": [{ "webhook_id": "uuid", "status_code": 200 }] },
  "error": null
}`,
  },
];

export default function DocsPage() {
  return (
    <div className="min-h-screen bg-white text-neutral-900">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-4 py-8 sm:px-6">
        <Link
          href="/"
          className="text-lg font-semibold tracking-tight text-neutral-900"
        >
          Paper<span className="text-indigo-600">Gen</span>
        </Link>
        <div className="flex items-center gap-5">
          <Link
            href="/keys"
            className="text-sm font-medium text-neutral-500 transition-colors hover:text-neutral-900"
          >
            API Keys
          </Link>
          <Link
            href="/webhooks"
            className="text-sm font-medium text-neutral-500 transition-colors hover:text-neutral-900"
          >
            Webhooks
          </Link>
          <a
            href="/api/v1/openapi.json"
            target="_blank"
            rel="noreferrer"
            className="text-sm font-medium text-indigo-600 transition-colors hover:text-indigo-700"
          >
            OpenAPI JSON
          </a>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl space-y-12 px-4 pb-24 sm:px-6">
        <section className="space-y-3">
          <h1 className="text-3xl font-semibold tracking-tight text-neutral-900">
            API Documentation
          </h1>
          <p className="text-sm leading-relaxed text-neutral-600">
            All <code className="rounded bg-neutral-100 px-1.5 py-0.5 text-xs">/api/v1/*</code>{" "}
            endpoints require an{" "}
            <code className="rounded bg-neutral-100 px-1.5 py-0.5 text-xs">x-api-key</code>{" "}
            header (30 requests/minute per key). Responses follow a consistent{" "}
            <code className="rounded bg-neutral-100 px-1.5 py-0.5 text-xs">
              {"{ success, data, error }"}
            </code>{" "}
            envelope.
          </p>
          <div className="flex flex-wrap gap-2 pt-1 text-xs text-neutral-600">
            <span className="rounded bg-neutral-100 px-2 py-1">200 OK</span>
            <span className="rounded bg-neutral-100 px-2 py-1">201 Created</span>
            <span className="rounded bg-neutral-100 px-2 py-1">400 Bad Request</span>
            <span className="rounded bg-neutral-100 px-2 py-1">401 Unauthorized</span>
            <span className="rounded bg-neutral-100 px-2 py-1">403 Revoked</span>
            <span className="rounded bg-neutral-100 px-2 py-1">404 Not Found</span>
            <span className="rounded bg-neutral-100 px-2 py-1">429 Rate Limited</span>
          </div>
        </section>

        <section className="space-y-8">
          <h2 className="text-lg font-semibold text-neutral-900">Endpoints</h2>
          {ENDPOINTS.map((ep) => (
            <div
              key={`${ep.method}-${ep.path}`}
              className="space-y-3 rounded-xl border border-neutral-200 p-5"
            >
              <div className="flex items-center gap-2.5">
                <span className="rounded bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">
                  {ep.method}
                </span>
                <code className="text-sm font-medium text-neutral-900">
                  {ep.path}
                </code>
              </div>
              <p className="text-xs text-neutral-600">{ep.summary}</p>
              <pre className="overflow-x-auto rounded-lg bg-neutral-950 p-3.5 text-xs text-neutral-100">
                <code>{ep.curl}</code>
              </pre>
              <pre className="overflow-x-auto rounded-lg bg-neutral-50 p-3.5 text-xs text-neutral-800 border border-neutral-200">
                <code>{ep.response}</code>
              </pre>
            </div>
          ))}
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-neutral-900">
            Webhook Signature Verification
          </h2>
          <p className="text-xs leading-relaxed text-neutral-600">
            Every webhook delivery includes{" "}
            <code className="rounded bg-neutral-100 px-1.5 py-0.5">
              x-papergen-signature
            </code>{" "}
            computed as an HMAC-SHA256 hex digest of the raw JSON body using your
            webhook secret.
          </p>
          <pre className="overflow-x-auto rounded-lg bg-neutral-950 p-4 text-xs text-neutral-100">
            <code>{`import crypto from "crypto";

function verifySignature(rawBody, signatureHeader, secret) {
  const expected = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex");
  return crypto.timingSafeEqual(
    Buffer.from(expected),
    Buffer.from(signatureHeader || "")
  );
}`}</code>
          </pre>
        </section>
      </main>
    </div>
  );
}
