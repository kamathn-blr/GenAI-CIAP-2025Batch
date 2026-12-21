// Runs the project on your own computer. Vercel does not use this file.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

const PORT = process.env.PORT || 3000;
const API = ['/api/web/generate', '/api/v1/generate', '/api/v1/export', '/api/v1/health', '/api/v1/webhooks/test', '/api/v1/webhooks/receiver'];
const FILES = ['/index.html', '/docs.html', '/style.css', '/app.js', '/openapi.json'];
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json' };

createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, 'http://localhost');
    if (API.includes(pathname)) {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const handler = (await import(`..${pathname}.js`)).default;
      const response = await handler.fetch(
        new Request(`http://localhost:${PORT}${req.url}`, {
          method: req.method,
          headers: req.headers,
          body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks),
        }),
      );
      res.writeHead(response.status, Object.fromEntries(response.headers));
      return res.end(Buffer.from(await response.arrayBuffer()));
    }
    const file = pathname === '/' ? '/index.html' : pathname;
    if (!FILES.includes(file)) {
      res.writeHead(404);
      return res.end('Not found');
    }
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] });
    res.end(await readFile(new URL(`../public${file}`, import.meta.url)));
  } catch (error) {
    console.error(error);
    res.writeHead(500);
    res.end('Server error');
  }
}).listen(PORT, () => console.log(`Open http://localhost:${PORT}`));
