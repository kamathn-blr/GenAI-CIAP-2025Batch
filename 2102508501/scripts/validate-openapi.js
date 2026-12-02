const fs = require('fs'); let failed = false;
function check(name, ok) { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`); if (!ok) failed = true; }
const text = fs.readFileSync('public/openapi.json', 'utf8'); let spec = {};
try { spec = JSON.parse(text); } catch (_) { check('valid JSON', false); process.exit(1); }
check('required top-level keys', spec.openapi === '3.0.3' && spec.info && spec.servers && spec.paths && spec.components);
function resolve(ref) { try { return ref.slice(2).split('/').reduce((value, key) => value[key], spec); } catch (_) { return null; } }
function scan(value) { if (!value || typeof value !== 'object') return true; if (value.$ref && !resolve(value.$ref)) return false; return Object.values(value).every(scan); }
check('all references resolve', scan(spec));
const needed = { '/api/analyze': ['200','400','401','405','429','502'], '/api/me': ['200','401','405','429'], '/api/webhook': ['200','400','401','405','429'] };
check('operation status codes are documented', Object.entries(needed).every(([path, codes]) => codes.every((code) => spec.paths[path]?.[path === '/api/me' ? 'get' : 'post']?.responses?.[code])));
check('no API key is included', !/pg_[a-f0-9]{16,}/i.test(text));
if (failed) process.exit(1);
