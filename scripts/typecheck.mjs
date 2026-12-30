// Type-checks every tsconfig.json in the repository, then fails if some code file belongs to none of them:
// an unchecked file would otherwise look fine.
import { execFile } from 'node:child_process';
import { join, relative } from 'node:path';
import { isCode, listFiles } from './files.mjs';

const files = listFiles();
const projects = files.filter((path) => /(^|\/)tsconfig\.json$/.test(path));
const checked = new Set();

/**
 * @param {string} project
 * @returns {Promise<{ error: import('node:child_process').ExecFileException | null, stdout: string, stderr: string }>}
 */
const check = (project) =>
  new Promise((resolve) => {
    const args = ['-p', project, '--listFiles', '--pretty', 'false'];
    execFile(join('node_modules', '.bin', 'tsc'), args, { maxBuffer: 64 * 1024 * 1024 }, (error, stdout, stderr) =>
      resolve({ error, stdout, stderr }),
    );
  });

// At once: none of them waits for another.
const results = await Promise.all(projects.map(check));
for (const [i, { error, stdout, stderr }] of results.entries()) {
  const messages = [];
  for (const line of stdout.split('\n')) {
    if (line.startsWith(process.cwd())) checked.add(relative('.', line.trim()));
    else if (line) messages.push(line);
  }
  if (error) {
    // Without a number, it did not even start.
    if (typeof error.code !== 'number') throw error;
    console.error(`${projects[i]}\n${messages.join('\n')}${stderr}`);
    process.exit(error.code);
  }
}

const unchecked = files.filter((path) => isCode(path) && !checked.has(path));
for (const path of unchecked)
  console.error(`${path}: error: no tsconfig.json includes this file, so nothing checks it.`);
if (unchecked.length > 0) process.exit(1);
