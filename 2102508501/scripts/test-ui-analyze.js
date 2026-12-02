process.env.UI_RATE_LIMIT_PER_MIN = '2';
const { sameOrigin, limitIp } = require('../api/_lib/ui');
function mock(headers = {}) { return { req: { headers, socket: { remoteAddress: '203.0.113.1' } }, res: { headers: {}, statusCode: 200, body: null, setHeader(k, v) { this.headers[k] = v; }, status(n) { this.statusCode = n; return this; }, json(b) { this.body = b; } } }; }
let failed = false; function check(name, ok) { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`); if (!ok) failed = true; }
let item = mock({ host: 'example.test', origin: 'https://example.test' }); check('same origin is allowed', sameOrigin(item.req));
item = mock({ host: 'example.test', origin: 'https://other.test' }); check('different origin is rejected', !sameOrigin(item.req));
item = mock({ host: 'example.test' }); check('missing Origin and Referer is rejected', !sameOrigin(item.req));
item = mock({ host: 'example.test', origin: 'https://example.test', 'x-forwarded-for': '198.51.100.7' }); check('first request has rate headers', limitIp(item.req, item.res) && item.res.headers['X-RateLimit-Limit'] === '2' && item.res.headers['X-RateLimit-Remaining'] === '1');
item = mock({ host: 'example.test', origin: 'https://example.test', 'x-forwarded-for': '198.51.100.7' }); limitIp(item.req, item.res);
item = mock({ host: 'example.test', origin: 'https://example.test', 'x-forwarded-for': '198.51.100.7' }); check('limit returns 429', !limitIp(item.req, item.res) && item.res.statusCode === 429 && item.res.headers['Retry-After']);
if (failed) process.exit(1);
