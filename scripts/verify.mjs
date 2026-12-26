// `pnpm verify`: the gate every change must pass, identical locally and in CI.
// One line per phase, the full output in .verify/<phase>.log, and it stops at the first failure.
import { spawn } from 'node:child_process';
import { closeSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { stripVTControlCharacters } from 'node:util';

/** One stage after another. The lanes of a stage run at the same time, and never use more than three cores together. */
const STAGES = [
  [['typecheck'], ['format:check', 'arte:check', 'lint']],
  // Vitest takes two cores.
  [['test'], ['equilibrio:corto', 'build', 'humo', 'medir:ci']],
];
const EXCERPT_LINES = 25;

/** What a pass would hide: how many tests ran, which game was played, what drew it. */
const DETAILS = [/^\s*Tests\s+(.+)$/m, /^ok (hash \w+ · \d+ partidas por equipo)/m, /(webgl .+?\))(?= ·)/];

// Start clean, so that a log always belongs to this run. The pictures of `pnpm ver` stay: someone may be looking at them.
mkdirSync('.verify', { recursive: true });
for (const file of readdirSync('.verify')) if (file.endsWith('.log')) rmSync(`.verify/${file}`);

/** @type {Set<import('node:child_process').ChildProcess>} */
const running = new Set();
let stopping = false;

/**
 * Each phase leads its own process group, so stopping it also stops what it started.
 *
 * @param {number} code
 */
function stop(code) {
  stopping = true;
  for (const { pid } of running) {
    try {
      if (pid !== undefined) process.kill(-pid, 'SIGTERM');
    } catch {
      // It has just finished by itself.
    }
  }
  process.exit(code);
}
process.on('SIGINT', () => stop(130));
process.on('SIGTERM', () => stop(143));

/** @param {string} phase */
async function run(phase) {
  const log = `.verify/${phase.replace(':check', '').replace(':', '-')}.log`;
  const fd = openSync(log, 'w');
  const start = performance.now();
  const child = spawn('pnpm', ['--silent', 'run', phase], { stdio: ['ignore', fd, fd], detached: true });
  running.add(child);
  /** @type {{ status: number | null, error?: Error }} */
  const { status, error } = await new Promise((resolve) => {
    child.on('error', (cause) => resolve({ status: null, error: cause }));
    child.on('exit', (code) => resolve({ status: code }));
  });
  running.delete(child);
  closeSync(fd);
  if (stopping) return;
  const seconds = ((performance.now() - start) / 1000).toFixed(1);
  const output = stripVTControlCharacters(readFileSync(log, 'utf8')).trimEnd();

  if (status === 0) {
    const detail = DETAILS.map((pattern) => pattern.exec(output)?.[1]).find(Boolean);
    console.log(`ok    ${phase.padEnd(16)} ${seconds}s${detail ? `  ${detail}` : ''}`);
    return;
  }
  console.log(`FAIL  ${phase.padEnd(16)} ${seconds}s  ${log}`);
  if (error) console.log(error.message);
  const lines = output.split('\n').filter((line) => line.trim() !== '');
  // CI keeps no files, so there the whole log goes to the output.
  const shown = process.env.CI ? lines : lines.slice(0, EXCERPT_LINES);
  console.log(shown.join('\n'));
  if (shown.length < lines.length) console.log(`... ${lines.length - shown.length} more lines in ${log}`);
  stop(status || 1);
}

const start = performance.now();
for (const lanes of STAGES)
  await Promise.all(
    lanes.map(async (phases) => {
      for (const phase of phases) await run(phase);
    }),
  );
const seconds = (performance.now() - start) / 1000;
console.log(`ok    all in ${seconds.toFixed(1)}s`);
const slowest = /^\s*Slowest\s+(.+)$/m.exec(stripVTControlCharacters(readFileSync('.verify/test.log', 'utf8')))?.[1];
if (slowest) console.log(`      slowest test files: ${slowest}`);
