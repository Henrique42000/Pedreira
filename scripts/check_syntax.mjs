import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.cwd();

function collectJsFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectJsFiles(full));
    } else if (entry.isFile() && /\.(m?js)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

const files = [
  path.join(root, 'server.js'),
  ...collectJsFiles(path.join(root, 'lib')),
  ...collectJsFiles(path.join(root, 'Modelo3D-Pedreira', 'saida', 'js')),
  ...collectJsFiles(path.join(root, 'scripts')),
].filter((f) => fs.existsSync(f));

let failed = 0;
for (const file of files) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (err) {
    failed++;
    console.error(`FAIL ${path.relative(root, file)}`);
    if (err.stderr) console.error(err.stderr.toString().trim());
  }
}

if (failed > 0) {
  console.error(`\nSyntax check failed: ${failed} of ${files.length} file(s).`);
  process.exit(1);
}
console.log(`Syntax check OK: ${files.length} file(s) validated.`);
