// `pnpm dev [--host]`: the game server and Vite, on the ports of this worktree. --host opens Vite to the local network.
import { once } from 'node:events';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import concurrently from 'concurrently';
import { devPorts } from './dev-ports.mjs';

/** @param {unknown} reason */
function fail(reason) {
  console.error(`error: ${reason instanceof Error ? reason.message : String(reason)}`);
  process.exit(1);
}

/** @param {number} port */
async function assertFree(port) {
  const probe = createServer().listen(port);
  try {
    await once(probe, 'listening');
  } catch (cause) {
    throw new Error(
      `port ${port} is not available. Is \`pnpm dev\` already running in this worktree? ` +
        'If not, choose another pair: DEV_PORT=<port> pnpm dev (the server takes the next one).',
      { cause },
    );
  }
  probe.close();
  await once(probe, 'close');
}

try {
  const { host } = parseArgs({ options: { host: { type: 'boolean', default: false } } }).values;
  const { client, server } = devPorts();
  // `node --watch` survives a failed start, and Vite would then proxy to whoever holds the port. So check first.
  await assertFree(client);
  await assertFree(server);

  const { result } = concurrently(
    [
      {
        name: 'SERVER',
        command: 'pnpm --filter @ce/server dev',
        // Loopback even with --host: the network reaches the game server through Vite's proxy.
        env: { PORT: String(server), LISTEN_HOST: '127.0.0.1', VILLAGES_DIR: resolve('.verify/pueblos') },
        prefixColor: 'yellow',
      },
      {
        name: 'CLIENT',
        command: `pnpm --filter @ce/client dev${host ? ' --host' : ''}`,
        prefixColor: 'green',
      },
    ],
    { killOthersOn: ['success', 'failure'] },
  );
  // Concurrently has already printed why a process ended.
  result.catch(() => process.exit(1));
} catch (error) {
  fail(error);
}
