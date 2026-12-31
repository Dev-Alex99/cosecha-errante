import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { expect, it } from 'vitest';
import { killGroup } from './groups.mjs';

const lead = (script: string): ChildProcess => spawn('sh', ['-c', script], { detached: true });

it('a group that has already ended by itself is no failure', async () => {
  const child = lead('exit 0');
  await once(child, 'close');
  expect(() => process.kill(-child.pid!, 'SIGKILL')).toThrow('ESRCH');
  expect(() => killGroup(child.pid)).not.toThrow();
});

it('ends whatever is left in a group, and any other failure is seen', async () => {
  // It closes when nobody has its output open, also what it started.
  const child = lead('sleep 60 & wait');
  expect(() => killGroup(child.pid, 'SIGNONE' as NodeJS.Signals)).toThrow('SIGNONE');
  killGroup(child.pid);
  expect(await once(child, 'close')).toEqual([null, 'SIGKILL']);
});
