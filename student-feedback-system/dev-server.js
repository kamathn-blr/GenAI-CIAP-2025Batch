const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const envPath = path.join(root, '.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match || match[1] in process.env) continue;
    process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}
const publicDir = path.join(root, 'public');
const handlers = {
  '/api/health': require('./api/health'),
  '/api/issues': require('./api/issues'),
  '/api/feedback': require('./api/feedback'),
};
const mime = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.json':'application/json; charset=utf-8', '.svg':'image/svg+xml' };

function sendJson(res, status, data) {
  if (res.writableEnded) return;
  res.statusCode = status;
  if (!res.hasHeader('Content-Type')) res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  const url = new URL(req.url, 'http://localhost');
  const handler = handlers[url.pathname];
  if (handler) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 64 * 1024) return sendJson(res, 413, { error: 'Request too large' });
      chunks.push(chunk);
    }
    try {
      req.body = size ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
    } catch (_) {
      return sendJson(res, 400, { error: 'Invalid JSON body' });
    }
    req.query = Object.fromEntries(url.searchParams.entries());
    res.status = code => { res.statusCode = code; return res; };
    res.json = data => sendJson(res, res.statusCode || 200, data);
    try { await handler(req, res); }
    catch (_) { sendJson(res, 500, { error: 'Internal server error' }); }
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res, 405, { error: 'Method not allowed' });
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); }
  catch (_) { return sendJson(res, 400, { error: 'Invalid URL path' }); }
  if (pathname === '/') pathname = '/index.html';
  if (pathname === '/docs' || pathname === '/docs/') pathname = '/docs.html';
  let file = path.resolve(publicDir, `.${pathname}`);
  if (!file.startsWith(publicDir + path.sep) && file !== path.join(publicDir, 'index.html')) return sendJson(res, 403, { error: 'Forbidden' });
  try { if ((await fs.promises.stat(file)).isDirectory()) file = path.join(file, 'index.html'); }
  catch (_) { /* Return a regular 404 below. */ }
  try {
    const content = await fs.promises.readFile(file);
    res.statusCode = 200;
    res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
    res.end(req.method === 'HEAD' ? undefined : content);
  } catch (_) { sendJson(res, 404, { error: 'Not found' }); }
});

const port = Number(process.env.PORT || 3000);
server.listen(port, '127.0.0.1', () => console.log(`Campus Voice running at http://localhost:${port}`));
