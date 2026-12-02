const http = require('http');
const { verifySignature } = require('../api/_lib/webhook');

if (process.loadEnvFile) process.loadEnvFile('.env');
http.createServer((req, res) => {
  const chunks = [];
  req.on('data', (chunk) => chunks.push(chunk));
  req.on('end', () => {
    const raw = Buffer.concat(chunks).toString();
    let payload = {};
    try { payload = JSON.parse(raw); } catch (_) { /* show invalid input below */ }
    const valid = verifySignature(req.headers['x-phishguard-signature'], raw);
    console.log(valid ? 'VALID' : 'INVALID', payload.event, req.headers['x-phishguard-delivery']);
    console.log(payload);
    res.writeHead(200).end();
  });
}).listen(4000, () => console.log('Webhook receiver listening on http://localhost:4000'));
