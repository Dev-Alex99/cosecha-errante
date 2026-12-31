/**
 * Ends a process group. If it has just ended by itself there is nothing left to do; any other failure is thrown.
 *
 * @param {number | undefined} leader Undefined if it could not even start.
 * @param {NodeJS.Signals} [signal]
 */
export function killGroup(leader, signal = 'SIGKILL') {
  if (leader === undefined) return;
  try {
    process.kill(-leader, signal);
  } catch (error) {
    if (/** @type {NodeJS.ErrnoException} */ (error).code !== 'ESRCH') throw error;
  }
}
