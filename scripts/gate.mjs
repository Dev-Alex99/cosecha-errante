import { execFileSync } from 'node:child_process';
import { BROWSER_TESTS } from './files.mjs';

/** Those that wait for the real clock. */
const LIVE = 'scripts/live.test.ts',
  LIVE_MENU = 'scripts/live-menu.test.ts';
/** Those that do little else than paint, for minutes where there is no graphics card. `medir` ran out of time beside them. */
const LUZ = 'scripts/luz.test.ts',
  LATE = 'scripts/late-drawings.test.ts';
/**
 * Phases that are not a script of package.json, but `test` with a part of the files: which ones.
 *
 * @type {Record<string, (file: string) => boolean>}
 */
export const TEST_PHASES = {
  'test:browser': (file) => BROWSER_TESTS.includes(file),
  'test:live': (file) => file === LIVE,
  'test:live-menu': (file) => file === LIVE_MENU,
  'test:pages': (file) => BROWSER_TESTS.includes(file) && ![LIVE, LIVE_MENU, LUZ, LATE].includes(file),
  'test:luz': (file) => file === LUZ,
  'test:late-drawings': (file) => file === LATE,
  'test:packages': (file) => file.startsWith('packages/'),
  'test:tools': (file) => file.startsWith('scripts/') && !BROWSER_TESTS.includes(file),
};
const FAST = ['typecheck', 'format:check', 'lint', 'arte:check'];
/** `humo` goes after `arte:check`, and then it does not pack the drawings again. */
const PAGE = ['build', 'humo', 'medir:ci'];
/**
 * What runs here. The lanes run at the same time and end at about the same time. For the first dozen seconds the one of
 * the browser leaves a core free, because `live` waits for the real clock, but it wants the others quick: what opens many
 * processes, the tests of the tools, goes after the light ones.
 */
export const LANES = [
  ['test:browser'],
  [...FAST, 'test:packages', 'test:tools'],
  ['equilibrio:corto', 'ritmo', ...PAGE],
];
/**
 * The same in CI, among several machines: `pnpm verify <machine>`. They have few cores and no graphics card, some are six
 * times slower than others, and what waits for the clock or measures time failed when it shared one with what paints or
 * plays. ci.yml has the same list. `live` used to have all the tests that wait for the clock, and was the last one to
 * end: `measures` runs a part of them once it has nothing left to measure. And `paint` had `luz` too: `pages` runs it
 * once it has ended the rest, which would run out of time beside it.
 *
 * @type {Record<string, string[][]>}
 */
export const MACHINES = {
  live: [['test:live']],
  pages: [['test:pages', 'test:luz']],
  paint: [['test:late-drawings']],
  measures: [[...PAGE, 'ritmo', 'test:live-menu']],
  rest: [[...FAST, 'test:packages', 'test:tools'], ['equilibrio:corto']],
};

/**
 * What `pnpm verify` may take on the machine of the project, in seconds. A little more than it takes when it runs every
 * test, or nobody would believe the notice. Every agent runs it many times, so a change that goes over has something to
 * make cheaper: raising this is not the way out. There is none for CI: the same code takes there up to six times as long
 * in one machine as in another.
 */
export const LIMIT = 28;

/**
 * What this branch changes since it parted from main, committed or not. Null if it cannot be known.
 *
 * @param {string} [cwd]
 * @returns {string[] | null}
 */
export function changedFiles(cwd = '.') {
  /** @param {string[]} args */
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  try {
    const base = git('merge-base', 'origin/main', 'HEAD').trim();
    // A file that moves has changed in both places.
    const changed = git('diff', '--name-only', '--no-renames', '--no-relative', '-z', base);
    return (changed + git('ls-files', '--others', '--exclude-standard', '-z')).split('\0').filter(Boolean);
  } catch {
    return null;
  }
}

/**
 * The packages whose tests cannot notice a change: it is all in other packages, and they use none of them. If anything
 * else changed, apart from documents, there are none: the tools and the configuration reach everything.
 *
 * @param {string[]} changed
 * @param {Map<string, Set<string>>} uses See packageUses.
 * @returns {string[]}
 */
export function outOfReach(changed, uses) {
  const touched = changed
    .filter((file) => !/^(docs|wiki)\/|\.md$/.test(file))
    .map((file) => /^packages\/([^/]+)\//.exec(file)?.[1] ?? '');
  if (touched.length === 0 || touched.some((name) => !uses.has(name))) return [];
  return [...uses].flatMap(([name, used]) => (touched.some((t) => t === name || used.has(t)) ? [] : name));
}

const SLOWEST_SHOWN = 8;

/**
 * The slowest test files of several runs of Vitest, from the line that slowest.ts leaves in each log.
 *
 * @param {string[]} logs
 */
export function slowestOf(logs) {
  return logs
    .flatMap((log) => /^\s*Slowest\s+(.+)$/m.exec(log)?.[1].split(', ') ?? [])
    .toSorted((a, b) => Number.parseFloat(b.split(' ')[1]) - Number.parseFloat(a.split(' ')[1]))
    .slice(0, SLOWEST_SHOWN)
    .join(', ');
}

/**
 * The tests that came closest to their limit, from the lines that slowest.ts leaves as well.
 *
 * @param {string[]} logs
 */
export function closestOf(logs) {
  return logs
    .flatMap((log) => [...log.matchAll(/^\s*Closest\s+(.+)$/gm)].map(([, test]) => test))
    .toSorted((a, b) => Number.parseFloat(b) - Number.parseFloat(a))
    .slice(0, SLOWEST_SHOWN);
}

/**
 * What to say at the end when it took too long, or null. It does not fail: on a shared machine the clock proves nothing.
 *
 * @param {number} seconds
 * @param {number} limit
 * @param {number} load Processes that were waiting for a core or using it.
 * @param {number} cores
 */
export function slowNotice(seconds, limit, load, cores) {
  if (seconds <= limit) return null;
  const busy = load > cores / 2;
  return (
    `SLOW  ${seconds.toFixed(1)}s, and the limit is ${limit}s. ` +
    (busy
      ? `The machine is busy (load ${load.toFixed(0)} on ${cores} cores): repeat it before blaming a change.`
      : 'If main takes less, your change made it slower: see "La puerta" in AGENTS.md.')
  );
}
