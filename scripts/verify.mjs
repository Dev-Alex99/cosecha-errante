// `pnpm verify`: the gate every change must pass. CI runs the same with every test; here, those of the packages that the
// change cannot reach are left out, and it says so.
// One line per phase, the full output in .verify/<phase>.log, and it stops at the first failure.
import { spawn } from 'node:child_process';
import { closeSync, globSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { availableParallelism, loadavg } from 'node:os';
import { stripVTControlCharacters } from 'node:util';
import { TEST_FILES, packageUses } from './files.mjs';
import { LIMIT, changedFiles, outOfReach, slowNotice } from './gate.mjs';

/**
 * The lanes run at the same time, and never use more than three cores together: Vitest takes two. The other lane takes
 * less than the tests, so what it does costs no time. It starts with what fails most and answers soonest,
 * and ends with what never fails.
 */
const LANES = [
  ['test'],
  ['typecheck', 'format:check', 'lint', 'arte:check', 'equilibrio:corto', 'build', 'humo', 'medir:ci', 'ritmo'],
];
const EXCERPT_LINES = 25;

/** What a pass would hide: how many tests ran, which game was played, what drew it. */
const DETAILS = [
  /^\s*Tests\s+(.+)$/m,
  /^(?:ok )?(coste .+)$/m,
  /^ok (hash \w+ · \d+ partidas por equipo)/m,
  /(webgl .+?\))(?= ·)/,
];

// Start clean, so that a log always belongs to this run. The pictures of `pnpm ver` stay: someone may be looking at them.
mkdirSync('.verify', { recursive: true });
for (const file of readdirSync('.verify')) if (file.endsWith('.log')) rmSync(`.verify/${file}`);

const uses = packageUses();
const changed = process.env.CI ? null : changedFiles();
const skipped = changed ? outOfReach(changed, uses) : [];
const kept = [...uses.keys()].filter((name) => !skipped.includes(name)).map((name) => `packages/${name}/`);
/** Vitest runs the files whose path contains one of these, or all of them. Its --exclude does nothing to its projects.
 * @type {Record<string, string[]>} */
const ARGUMENTS = { test: skipped.length > 0 ? ['scripts/', ...kept] : [] };

/** @type {Set<import('node:child_process').ChildProcess>} */
const running = new Set();
let stopping = false;
/** What the phases warn about without failing, for the end: in the middle nobody reads it.
 * @type {string[]} */
const notices = [];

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
  // Not at once: when the output is a pipe, as in CI, what is still on its way would be lost.
  process.exitCode = code;
  setTimeout(() => process.exit(), 5000).unref();
}
process.on('SIGINT', () => stop(130));
process.on('SIGTERM', () => stop(143));

/** @param {string} phase */
async function run(phase) {
  const log = `.verify/${phase.replace(':check', '').replace(':', '-')}.log`;
  const fd = openSync(log, 'w');
  const start = performance.now();
  // The scripts of package.json, without the third of a second that pnpm takes to start each one.
  const child = spawn(process.execPath, ['--run', phase, '--', ...(ARGUMENTS[phase] ?? [])], {
    stdio: ['ignore', fd, fd],
    detached: true,
  });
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
    notices.push(...output.split('\n').filter((line) => line.startsWith('SLOW  ')));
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
  console.log(
    `FAIL  the gate is closed: ${phase} failed after ${seconds}s. Whatever was still running did not finish.`,
  );
  stop(status || 1);
}

const start = performance.now();
await Promise.all(
  LANES.map(async (phases) => {
    for (const phase of phases) if (!stopping) await run(phase);
  }),
);
if (!stopping) {
  const seconds = (performance.now() - start) / 1000;
  console.log(`ok    all in ${seconds.toFixed(1)}s`);
  const log = stripVTControlCharacters(readFileSync('.verify/test.log', 'utf8'));
  const slowest = /^\s*Slowest\s+(.+)$/m.exec(log)?.[1];
  if (slowest) console.log(`      slowest test files: ${slowest}`);
  if (skipped.length > 0) {
    // From what Vitest says that it ran, not from what it was asked.
    const ran = Number(/^\s*Test Files\s.*\((\d+)\)$/m.exec(log)?.[1]);
    const all = globSync(TEST_FILES).length;
    console.log(
      `skip  ${all - ran} of ${all} test files, those of ${skipped.join(' and ')}: they use nothing that changed. CI runs them; here, \`pnpm test\`.`,
    );
  }
  const notice = process.env.CI ? null : slowNotice(seconds, LIMIT, loadavg()[0], availableParallelism());
  if (notice) notices.push(notice);
  for (const line of notices) console.log(line);
}
