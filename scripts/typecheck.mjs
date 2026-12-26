// Type-checks every tsconfig.json in the repository, then fails if some code file belongs to none of them:
// an unchecked file would otherwise look fine.
import { spawnSync } from 'node:child_process';
import { join, relative } from 'node:path';
import { isCode, listFiles } from './files.mjs';

const files = listFiles();
const projects = files.filter((path) => /(^|\/)tsconfig\.json$/.test(path));
const checked = new Set();

for (const project of projects) {
  const args = ['-p', project, '--listFiles', '--pretty', 'false'];
  const { status, stdout, stderr, error } = spawnSync(join('node_modules', '.bin', 'tsc'), args, {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (error) throw error;
  const messages = [];
  for (const line of stdout.split('\n')) {
    if (line.startsWith(process.cwd())) checked.add(relative('.', line.trim()));
    else if (line) messages.push(line);
  }
  if (status !== 0) {
    console.error(`${project}\n${messages.join('\n')}${stderr}`);
    process.exit(status ?? 1);
  }
}

const unchecked = files.filter((path) => isCode(path) && !checked.has(path));
for (const path of unchecked)
  console.error(`${path}: error: no tsconfig.json includes this file, so nothing checks it.`);
if (unchecked.length > 0) process.exit(1);
