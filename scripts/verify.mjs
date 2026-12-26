// `pnpm verify`: the gate every change must pass, identical locally and in CI.
// One line per phase, the full output in .verify/<phase>.log, and it stops at the first failure.
import { spawnSync } from 'node:child_process';
import { closeSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { stripVTControlCharacters } from 'node:util';

const PHASES = ['typecheck', 'format:check', 'lint', 'test', 'build', 'humo'];
const EXCERPT_LINES = 25;

// Start clean, so that a log always belongs to this run. The pictures of `pnpm ver` stay: someone may be looking at them.
mkdirSync('.verify', { recursive: true });
for (const file of readdirSync('.verify')) if (file.endsWith('.log')) rmSync(`.verify/${file}`);

for (const phase of PHASES) {
  const log = `.verify/${phase.replace(':check', '')}.log`;
  const fd = openSync(log, 'w');
  const start = performance.now();
  const { status, error } = spawnSync('pnpm', ['--silent', 'run', phase], { stdio: ['ignore', fd, fd] });
  closeSync(fd);
  const seconds = ((performance.now() - start) / 1000).toFixed(1);
  const output = stripVTControlCharacters(readFileSync(log, 'utf8')).trimEnd();

  if (status === 0) {
    // How many tests ran, or what drew the game: a pass would hide both.
    const detail = /^\s*Tests\s+(.+)$/m.exec(output)?.[1] ?? /webgl .+?\)(?= ·)/.exec(output)?.[0];
    console.log(`ok    ${phase.padEnd(12)} ${seconds}s${detail ? `  ${detail}` : ''}`);
    continue;
  }
  console.log(`FAIL  ${phase.padEnd(12)} ${seconds}s  ${log}`);
  if (error) console.log(error.message);
  const lines = output.split('\n').filter((line) => line.trim() !== '');
  // CI keeps no files, so there the whole log goes to the output.
  const shown = process.env.CI ? lines : lines.slice(0, EXCERPT_LINES);
  console.log(shown.join('\n'));
  if (shown.length < lines.length) console.log(`... ${lines.length - shown.length} more lines in ${log}`);
  process.exit(status || 1);
}
