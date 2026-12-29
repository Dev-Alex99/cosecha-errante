import { execFileSync } from 'node:child_process';

/**
 * What `pnpm verify` may take on the machine of the project, in seconds. A little more than it takes when it runs every
 * test, or nobody would believe the notice. Every agent runs it many times, so a change that goes over has something to
 * make cheaper: raising this is not the way out. There is none for CI: almost the same code takes there from 60 to
 * 110, depending on the machine.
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
