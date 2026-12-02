process.env.APP_API_KEYS = 'teacher:key-t,demo:key-d:3,legacykey';
process.env.RATE_LIMIT_PER_MIN = '5';
const { authenticate } = require('../api/_lib/auth');

function mock(key) {
  return { req: { headers: key ? { 'x-api-key': key } : {} }, res: {
    headers: {}, statusCode: 200, body: null,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  } };
}
let failed = false;
function check(name, ok) { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`); if (!ok) failed = true; }
function call(key) { const { req, res } = mock(key); return { client: authenticate(req, res), res }; }

let item = call(); check('missing key returns 401', !item.client && item.res.statusCode === 401);
item = call('wrong'); check('wrong key returns 401', !item.client && item.res.statusCode === 401);
item = call('key-t'); check('teacher key is allowed', item.client?.name === 'teacher' && item.res.headers['X-RateLimit-Remaining'] === '4');
item = call('legacykey'); check('legacy key is allowed', item.client?.name === 'default');
for (let i = 0; i < 2; i += 1) call('key-d');
item = call('key-d'); check('demo allows three requests', item.client && item.res.headers['X-RateLimit-Remaining'] === '0');
item = call('key-d'); check('demo fourth request returns 429', !item.client && item.res.statusCode === 429 && item.res.headers['Retry-After']);
item = call('key-t'); check('teacher has separate counter', item.client?.name === 'teacher');
for (let i = 0; i < 3; i += 1) call('key-t');
item = call('key-t'); check('teacher sixth request returns 429', !item.client && item.res.statusCode === 429);
if (failed) process.exit(1);
