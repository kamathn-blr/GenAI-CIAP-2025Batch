import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';

// Load environment variables from .env
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.PORT || 3000;

// Dynamic import for CommonJS api handlers
async function getApiHandler(endpoint) {
  try {
    const apiPath = path.join(__dirname, 'api', `${endpoint}.js`);
    if (fs.existsSync(apiPath)) {
      const module = await import(`file://${apiPath}`);
      return module.default || module;
    }
  } catch (err) {
    console.error(`Error loading API handler for ${endpoint}:`, err);
  }
  return null;
}

async function startServer() {
  // Create Vite server in middleware mode
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: 'spa',
  });

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    // Check if it's an API route
    if (pathname.startsWith('/api/')) {
      const endpoint = pathname.replace('/api/', '').split('/')[0].split('?')[0];
      const handler = await getApiHandler(endpoint);

      if (handler) {
        try {
          await handler(req, res);
        } catch (err) {
          console.error(`Unhandled error in /api/${endpoint}:`, err);
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: { status: 500, message: 'Internal Server Error' } }));
          }
        }
        return;
      } else {
        res.statusCode = 404;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: { status: 404, message: 'API Route Not Found' } }));
        return;
      }
    }

    // Let Vite handle frontend assets, HMR, and SPA
    vite.middlewares(req, res);
  });

  server.listen(PORT, () => {
    console.log(`\n========================================`);
    console.log(`🚀 CodeGenerator Server Running!`);
    console.log(`📍 Web App: http://localhost:${PORT}`);
    console.log(`========================================\n`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
