// What each machine of .github/workflows/partidas.yml runs: the order that somebody has written, for its part of the
// games or to join them all. The order comes in the environment and goes on as a list of words, so no shell reads it.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';
import { readOrder } from './equilibrio/parts.ts';

try {
  const [command, ...args] = readOrder(process.env['ORDEN'] ?? '');
  const child = spawn(
    process.execPath,
    [join(import.meta.dirname, `${command}.ts`), ...args, ...process.argv.slice(2)],
    { stdio: 'inherit' },
  );
  const [status] = (await once(child, 'exit')) as [number | null];
  process.exitCode = status ?? 1;
} catch (error) {
  console.error(`error: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
