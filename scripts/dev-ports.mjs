import { createHash } from 'node:crypto';
import { resolve } from 'node:path';

// Below the ephemeral range of Linux, macOS and Windows, and free of ports that browsers block.
const FIRST = 20_000;
const PAIRS = 5_000;

/**
 * The ports of `pnpm dev`. Each worktree gets its own pair from its path, so that its client can only reach its own
 * server. DEV_PORT fixes the pair by hand: the client takes it and the server the next one.
 *
 * @param {{ DEV_PORT?: string }} [env]
 * @param {string} [root]
 */
export function devPorts(env = process.env, root = resolve(import.meta.dirname, '..')) {
  if (!env.DEV_PORT) {
    const client = FIRST + 2 * (createHash('sha256').update(root).digest().readUInt32BE() % PAIRS);
    return { client, server: client + 1 };
  }
  const client = Number(env.DEV_PORT);
  if (!Number.isInteger(client) || client < 1024 || client > 65_534)
    throw new Error(`DEV_PORT must be a whole number from 1024 to 65534, not "${env.DEV_PORT}".`);
  return { client, server: client + 1 };
}
