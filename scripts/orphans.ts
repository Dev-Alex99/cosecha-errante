import { spawn } from 'node:child_process';

/** When the input closes, whatever was being watched is gone for good, with its children and its folder. */
const SCRIPT = `
while read -r slot pid; do eval "pid_$slot=$pid"; done
for pid in $pid_0 $pid_1; do kill -9 "-$pid"; done
rm -rf "$1" || { sleep 1; rm -rf "$1"; }`;

export interface Guard {
  /** From now on, `slot` holds the process group led by `pid`, or nothing. */
  watch(slot: 0 | 1, pid?: number): void;
  /** There is nothing left to clean up. */
  dismiss(): void;
}

/**
 * Nobody can clean up after being killed with SIGKILL, so a small shell waits for that: its input closes when this
 * process ends, however it ends, and then it kills the groups it was told about and deletes the folder.
 */
export function guard(folder: string): Guard {
  const shell = spawn('sh', ['-c', SCRIPT, 'sh', folder], { stdio: ['pipe', 'ignore', 'ignore'], detached: true });
  shell.unref();
  // It may already be gone when a tool closes in a hurry.
  shell.stdin.on('error', () => {});
  return {
    watch: (slot, pid) => void shell.stdin.write(`${slot} ${pid ?? ''}\n`),
    dismiss: () => void shell.kill('SIGKILL'),
  };
}
