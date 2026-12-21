
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const currentFile = fileURLToPath(import.meta.url);
const root = path.resolve(path.dirname(currentFile), '../src');

const files = [];

function collect(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      collect(fullPath);
    } else if (entry.isFile() && fullPath.endsWith('.js')) {
      files.push(fullPath);
    }
  }
}

collect(root);

let failed = false;

for (const file of files) {
  const result = spawnSync(
    process.execPath,
    ['--check', file],
    { stdio: 'inherit' }
  );

  if (result.status !== 0) {
    failed = true;
    console.error(`Syntax error in: ${file}`);
  }
}

if (failed) {
  process.exit(1);
}

console.log(`Syntax check passed for ${files.length} backend JavaScript files.`);
