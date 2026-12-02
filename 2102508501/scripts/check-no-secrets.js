const fs = require('fs'), path = require('path');
const roots = ['public', 'api', path.join('..', '..', 'extension')];
function walk(dir) { return fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((item) => item.isDirectory() ? walk(path.join(dir, item.name)) : [path.join(dir, item.name)]) : []; }
const bad = roots.flatMap(walk).filter((file) => /pg_[a-f0-9]{16,}|DEMO_API_KEY/i.test(fs.readFileSync(file).toString()));
bad.forEach((file) => console.log(file));
if (bad.length) process.exit(1);
console.log('PASS no browser-visible API keys found');
