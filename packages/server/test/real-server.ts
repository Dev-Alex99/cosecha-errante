import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import type { TestContext } from 'vitest';
import type { LogEvent } from '../src/log.ts';

/** Goes before the server: ends it when the process of the tests does, even if that one was killed. */
const END_WITH_TESTS = "data:text/javascript,process.on('disconnect', () => process.exit())";
/** More than the server takes to say goodbye, and less than Vitest waits for the end of a test. */
const KILL_AFTER_MS = 5000;

interface Running {
  child: ChildProcess;
  /** Its log, one line at a time. */
  next: () => Promise<LogEvent>;
}

/**
 * Starts the real server, as tools do, until the test ends. Tests start it only from here, or a test that runs out of time
 * would leave it running: nothing after its `await` happens, not even a `finally`.
 */
export function start(
  { onTestFinished }: TestContext,
  port: number,
  nodeOptions: string[] = [],
  env: NodeJS.ProcessEnv = {},
): Running {
  const entry = join(import.meta.dirname, '../src/index.ts');
  const child = spawn(process.execPath, ['--import', END_WITH_TESTS, ...nodeOptions, entry], {
    env: { ...process.env, PORT: String(port), LISTEN_HOST: '127.0.0.1', ...env },
    stdio: ['ignore', 'pipe', 'inherit', 'ipc'],
  });
  onTestFinished(async () => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    const exited = once(child, 'exit');
    child.kill();
    const timer = setTimeout(() => child.kill('SIGKILL'), KILL_AFTER_MS);
    await exited;
    clearTimeout(timer);
  });
  const lines = createInterface({ input: child.stdout! })[Symbol.asyncIterator]();
  return { child, next: async () => JSON.parse((await lines.next()).value) as LogEvent };
}
