/**
 * What `pnpm verify` may take, in seconds, on the machine of the project and in CI, which draws by software. A little
 * more than it takes (25, and from 64 to 96 in CI), or nobody would believe the notice. Every agent runs it many times,
 * so a change that goes over has something to make cheaper: raising this is not the way out.
 */
export const LIMIT = { here: 28, ci: 110 };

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
