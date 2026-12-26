import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { createServer, type AddressInfo } from 'node:net';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { afterEach, expect, it } from 'vitest';
import type { LogEvent } from '../src/log.ts';

const ENTRY = fileURLToPath(new URL('../src/index.ts', import.meta.url));
let child: ChildProcess | undefined;

/** Starts the real server, as tools do, and reads its log one line at a time. */
function start(port: number): () => Promise<LogEvent> {
  const server = spawn(process.execPath, [ENTRY], {
    env: { ...process.env, PORT: String(port), LISTEN_HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  child = server;
  const lines = createInterface({ input: server.stdout })[Symbol.asyncIterator]();
  return async () => JSON.parse((await lines.next()).value) as LogEvent;
}

afterEach(async () => {
  if (child?.exitCode !== null) return;
  child.kill();
  await once(child, 'exit');
});

it('with PORT=0 logs the real port first, then one JSON line per event', async () => {
  const next = start(0);
  const first = await next();
  if (first.event !== 'start') throw new Error(`unexpected first event: ${first.event}`);
  expect(first.port).toBeGreaterThan(0);

  const health = await fetch(`http://127.0.0.1:${first.port}/health`);
  expect(await health.json()).toEqual({ ok: true, rooms: 0 });

  const ws = new WebSocket(`ws://127.0.0.1:${first.port}/ws`);
  await once(ws, 'open');
  ws.send(JSON.stringify({ t: 'create', name: 'Ana' }));
  expect(await next()).toMatchObject({ event: 'room-created' });
  expect(await next()).toMatchObject({ event: 'join', player: 0, resumed: false });
  ws.close();
  expect(await next()).toMatchObject({ event: 'leave', player: 0 });
});

it('an anonymous hostile message does not end the process nor the games of others', async () => {
  const next = start(0);
  const first = await next();
  if (first.event !== 'start') throw new Error(`unexpected first event: ${first.event}`);
  const connect = async (): Promise<WebSocket> => {
    const ws = new WebSocket(`ws://127.0.0.1:${first.port}/ws`);
    ws.binaryType = 'arraybuffer';
    await once(ws, 'open');
    return ws;
  };
  const player = await connect();
  player.send(JSON.stringify({ t: 'create', name: 'Ana' }));
  await once(player, 'message');

  const evil = await connect();
  const answer = once(evil, 'message');
  evil.send('{"t":"join","code":{"toString":null,"valueOf":null}}');
  const [{ data }] = (await answer) as [{ data: string }];
  expect(JSON.parse(data)).toEqual({ t: 'error', reason: 'bad-request' });
  await once(player, 'message');
  expect(player.readyState).toBe(WebSocket.OPEN);
  player.close();
  evil.close();
});

it('logs an error and exits when the port is taken', async () => {
  const holder = createServer().listen(0, '127.0.0.1');
  await once(holder, 'listening');
  const { port } = holder.address() as AddressInfo;
  const next = start(port);
  const event = await next();
  expect(event).toMatchObject({ event: 'error', message: expect.stringContaining(`port ${port} is already in use`) });
  if (child?.exitCode === null) await once(child, 'exit');
  expect(child?.exitCode).toBe(1);
  holder.close();
});
