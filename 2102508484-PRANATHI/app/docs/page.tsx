import Link from 'next/link';
export default function Docs(){return <main className="docs-page"><div className="docs-wrap"><Link href="/" className="docs-back">← Back to RouteSutra</Link><div className="eyebrow">ROUTESUTRA DEVELOPER HUB</div><h1>Build with <em>RouteSutra.</em></h1><p className="docs-lead">A lightweight REST interface for AI-assisted public transport route planning. All fare and duration values in this student prototype are illustrative estimates.</p><div className="docs-callout"><b>Quick start</b><p>Set <code>WAYORA_API_KEY</code> in your server environment, then send it in the <code>X-API-Key</code> header. Never expose this key in browser-side code.</p></div><h2>Authentication</h2><p>Protected endpoints require an API key in the <code>X-API-Key</code> request header. Missing or invalid keys return <code>401 Unauthorized</code>. If server authentication is not configured, protected endpoints return <code>503</code>.</p><h2>Create a route plan</h2><div className="endpoint"><span>POST</span> /api/v1/plan</div><pre>{`{
  "origin": "Indiranagar, Bengaluru",
  "destination": "Majestic, Bengaluru",
  "preference": "balanced",
  "passengers": 1
}`}</pre><h3>Preference values</h3><ul><li><code>balanced</code> — compare a balanced mix of time and cost.</li><li><code>fastest</code> — prioritise the quickest illustrative option.</li><li><code>cheapest</code> — prioritise the lowest illustrative fare.</li></ul><h3>Success response</h3><pre>{`{
  "success": true,
  "trip": { "origin": "...", "destination": "...", "passengers": 1 },
  "routes": [ { "name": "...", "duration": "...", "fare": 35 } ],
  "ai": { "provider": "Google Gemini", "mode": "AI enhanced" },
  "disclaimer": "..."
}`}</pre><h2>Webhook subscription validation</h2><div className="endpoint"><span>POST</span> /api/webhooks/subscribe</div><p>Protected. Validates an HTTPS destination and returns a <code>201 Created</code> subscription receipt.</p><pre>{`{ "url": "https://your-domain.com/webhooks/wayora" }`}</pre><h2>Send a test webhook</h2><div className="endpoint"><span>POST</span> /api/webhooks/test</div><p>Protected. Sends a sample <code>plan.created</code> event to the supplied HTTPS URL. The receiver gets <code>X-Wayora-Event</code> and <code>X-Wayora-Signature</code> headers. The signature is HMAC-SHA256 when <code>WEBHOOK_SECRET</code> is configured.</p><pre>{`{
  "url": "https://your-domain.com/webhooks/wayora",
  "origin": "Indiranagar",
  "destination": "Majestic"
}`}</pre><h2>Errors and status codes</h2><div className="status-table"><div><b>200</b><span>Request succeeded</span></div><div><b>201</b><span>Webhook subscription validated</span></div><div><b>400</b><span>Malformed JSON or missing required fields</span></div><div><b>401</b><span>Missing or invalid API key</span></div><div><b>422</b><span>Invalid field value or non-HTTPS webhook URL</span></div><div><b>502</b><span>Webhook destination returned a failure</span></div><div><b>503</b><span>API authentication is not configured</span></div></div><h2>Example cURL</h2><pre>{`curl -X POST https://YOUR-DEPLOYMENT.vercel.app/api/v1/plan \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: YOUR_WAYORA_API_KEY" \\
  -d '{"origin":"Indiranagar","destination":"Majestic","preference":"fastest"}'`}</pre><div className="docs-foot">ROUTESUTRA AI · GEN AI APPLICATIONS · CIA-P 2026</div></div></main>}
