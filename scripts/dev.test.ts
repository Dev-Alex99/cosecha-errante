import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { loadConfigFromFile } from 'vite';
import { describe, expect, it } from 'vitest';
import { devPorts } from './dev-ports.mjs';

const ROOT = resolve(import.meta.dirname, '..');

describe('the ports of a worktree', () => {
  it('depend only on its path, so each worktree has its own pair', () => {
    const roots = ['/work/a', '/work/b', '/work/c', ROOT];
    const pairs = roots.map((root) => devPorts({}, root));
    expect(roots.map((root) => devPorts({}, root))).toEqual(pairs);
    expect(new Set(pairs.flatMap((p) => [p.client, p.server])).size).toBe(2 * roots.length);
    for (const { client, server } of pairs) {
      expect(client).toBeGreaterThanOrEqual(20_000);
      expect(server).toBeLessThan(30_000);
    }
  });

  it('can be fixed by hand with DEV_PORT', () => {
    expect(devPorts({ DEV_PORT: '5173' }, '/work/a')).toEqual({ client: 5173, server: 5174 });
    for (const bad of ['0', '80', '65535', '5173.5', 'abc'])
      expect(() => devPorts({ DEV_PORT: bad })).toThrow('DEV_PORT must be');
  });

  it('are the ones Vite uses, without looking for others and only on this machine', async () => {
    const file = join(ROOT, 'packages/client/vite.config.ts');
    const loaded = await loadConfigFromFile({ command: 'serve', mode: 'development' }, file);
    const { client, server } = devPorts();
    expect(loaded?.config.server).toMatchObject({
      port: client,
      strictPort: true,
      proxy: { '/ws': { target: `ws://127.0.0.1:${server}` } },
    });
    expect(loaded?.config.server?.host).toBeUndefined();
  });
});

describe('pnpm dev', () => {
  const dev = (port: number, ...args: string[]) =>
    spawnSync(process.execPath, [join(ROOT, 'scripts/dev.mjs'), ...args], {
      env: { ...process.env, DEV_PORT: String(port) },
      encoding: 'utf8',
      timeout: 10_000,
    });

  it('starts nothing when either port is taken, and says how to choose others', async () => {
    // Not a port chosen by the system: its neighbour would often belong to another program.
    const { server: port } = devPorts({}, join(ROOT, 'dev.test'));
    const holder = createServer().listen(port, '127.0.0.1');
    await once(holder, 'listening');
    for (const base of [port, port - 1]) {
      const { status, stdout, stderr } = dev(base);
      expect(status).toBe(1);
      expect(stdout).toBe('');
      expect(stderr).toContain(`port ${port} is not available`);
      expect(stderr).toContain('DEV_PORT=<port> pnpm dev');
    }
    holder.close();
  });

  it('rejects options it does not know', () => {
    const { status, stderr } = dev(5173, '--hots');
    expect(status).toBe(1);
    expect(stderr).toContain("Unknown option '--hots'");
  });
});
