const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', 'extension'); let failed = false;
function check(name, ok) { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`); if (!ok) failed = true; }
let manifest = {}; try { manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'))); } catch (_) {}
check('manifest is MV3', manifest.manifest_version === 3);
check('required permissions exist', ['storage','contextMenus','notifications','activeTab','scripting'].every((p) => manifest.permissions?.includes(p)));
check('no broad host permission', !JSON.stringify(manifest).includes('<all_urls>'));
const files = ['popup.html','popup.css','popup.js','options.html','options.js','background.js','lib/api.js','icons/icon16.png','icons/icon48.png','icons/icon128.png'];
check('referenced files exist', files.every((file) => fs.existsSync(path.join(root, file))));
function walk(dir) { return fs.readdirSync(dir, { withFileTypes: true }).flatMap((item) => item.isDirectory() ? walk(path.join(dir, item.name)) : [path.join(dir, item.name)]); }
check('no API key is hardcoded', !walk(root).some((file) => /pg_[a-f0-9]{16,}/i.test(fs.readFileSync(file).toString())));
if (failed) process.exit(1);
