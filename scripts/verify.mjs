// `pnpm verify`: the gate every change must pass. CI runs the same with every test; here, those of the packages that the
// change cannot reach are left out, and it says so.
// One line per phase, the full output in .verify/<phase>.log, and it stops at the first failure.
import { spawn } from 'node:child_process';
import { closeSync, globSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { availableParallelism, loadavg } from 'node:os';
import { stripVTControlCharacters } from 'node:util';
import { BROWSER_TESTS, TEST_FILES, packageUses } from './files.mjs';
import { LIMIT, changedFiles, outOfReach, slowNotice, slowestOf } from './gate.mjs';

/** Phases that are not a script of package.json, but `test` with a part of the files. */
const BROWSER = 'test:browser',
  PACKAGES = 'test:packages',
  TOOLS = 'test:tools';
const FAST = ['typecheck', 'format:check', 'lint', 'arte:check'];
const GAMES = ['equilibrio:corto', 'ritmo'];
/** `humo` goes after `arte:check`, and then it does not pack the drawings again. */
const PAGE = ['build', 'humo', 'medir:ci'];
/**
 * The lanes run at the same time and end at about the same time. For the first dozen seconds the one of the browser
 * leaves a core free, because `live` waits for the real clock, but it wants the others quick: what opens many processes,
 * the tests of the tools, goes after the light ones. In CI there are only two lanes: without a graphics card its few
 * cores are already busy painting, and what shares them runs out of time.
 */
const LANES = process.env.CI
  ? [['test'], [...FAST, ...GAMES, ...PAGE]]
  : [[BROWSER], [...FAST, PACKAGES, TOOLS], [...GAMES, ...PAGE]];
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
const all = globSync(TEST_FILES);
const tests = all.filter((file) => !skipped.some((name) => file.startsWith(`packages/${name}/`)));
/** Vitest runs the files whose path contains one of these. Its --exclude does nothing to its projects.
 * @type {Record<string, string[]>} */
const PARTS = {
  [BROWSER]: tests.filter((file) => BROWSER_TESTS.includes(file)),
  [PACKAGES]: tests.filter((file) => file.startsWith('packages/')),
  [TOOLS]: tests.filter((file) => file.startsWith('scripts/') && !BROWSER_TESTS.includes(file)),
};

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
  const child = spawn(process.execPath, ['--run', PARTS[phase] ? 'test' : phase, '--', ...(PARTS[phase] ?? [])], {
    stdio: ['ignore', fd, fd],
    detached: true,
    // `arte.test.ts` and `humo` leave out what `arte:check` does: it takes seconds, and more with each drawing.
    env: { ...process.env, ARTE_CHECKED: '1' },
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
    if (process.env.CI && ['test', 'medir:ci'].includes(phase))
      console.log(
        output
          .split('\n')
          .filter((l) => /KEPT|DUMP|SAID|fuga|PROBE|WHERE/.test(l))
          .join('\n'),
      );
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
  const logs = (process.env.CI ? ['test'] : ['test-browser', 'test-packages', 'test-tools']).map((name) =>
    stripVTControlCharacters(readFileSync(`.verify/${name}.log`, 'utf8')),
  );
  const slowest = slowestOf(logs);
  if (slowest) console.log(`      slowest test files: ${slowest}`);
  if (skipped.length > 0) {
    // From what Vitest says that it ran, not from what it was asked.
    const ran = logs.reduce((sum, log) => sum + Number(/^\s*Test Files\s.*\((\d+)\)$/m.exec(log)?.[1]), 0);
    console.log(
      `skip  ${all.length - ran} of ${all.length} test files, those of ${skipped.join(' and ')}: they use nothing that changed. CI runs them; here, \`pnpm test\`.`,
    );
  }
  const notice = process.env.CI ? null : slowNotice(seconds, LIMIT, loadavg()[0], availableParallelism());
  if (notice) notices.push(notice);
  for (const line of notices) console.log(line);
}
