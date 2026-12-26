import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { connect as connectTcp, createServer, type AddressInfo } from 'node:net';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { expect, it, type TestContext } from 'vitest';
import { PROTOCOL_VERSION } from '@ce/shared';
import type { LogEvent } from '../src/log.ts';

const ENTRY = fileURLToPath(new URL('../src/index.ts', import.meta.url));
const CREATE = JSON.stringify({ v: PROTOCOL_VERSION, t: 'create', name: 'Ana' });
const HANDSHAKE =
  'GET /ws HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
  'Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: AAAAAAAAAAAAAAAAAAAAAA==\r\n\r\n';

interface Running {
  child: ChildProcess;
  /** Its log, one line at a time. */
  next: () => Promise<LogEvent>;
}

/** Starts the real server, as tools do, until the test ends. */
function start({ onTestFinished }: TestContext, port: number, nodeOptions: string[] = []): Running {
  const child = spawn(process.execPath, [...nodeOptions, ENTRY], {
    env: { ...process.env, PORT: String(port), LISTEN_HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  onTestFinished(async () => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    child.kill();
    await once(child, 'exit');
  });
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  return { child, next: async () => JSON.parse((await lines.next()).value) as LogEvent };
}

it.concurrent('with PORT=0 logs the real port first, then one JSON line per event', async (test) => {
  const { next } = start(test, 0);
  const first = await next();
  if (first.event !== 'start') throw new Error(`unexpected first event: ${first.event}`);
  expect(first.port).toBeGreaterThan(0);

  const health = await fetch(`http://127.0.0.1:${first.port}/health`);
  expect(await health.json()).toEqual({ ok: true, rooms: 0 });

  const ws = new WebSocket(`ws://127.0.0.1:${first.port}/ws`);
  await once(ws, 'open');
  ws.send(CREATE);
  expect(await next()).toMatchObject({ event: 'room-created' });
  expect(await next()).toMatchObject({ event: 'join', player: 0, resumed: false });
  ws.close();
  expect(await next()).toMatchObject({ event: 'leave', player: 0 });
});

it.concurrent('an anonymous hostile message does not end the process nor the games of others', async (test) => {
  const { next } = start(test, 0);
  const first = await next();
  if (first.event !== 'start') throw new Error(`unexpected first event: ${first.event}`);
  const connect = async (): Promise<WebSocket> => {
    const ws = new WebSocket(`ws://127.0.0.1:${first.port}/ws`);
    ws.binaryType = 'arraybuffer';
    await once(ws, 'open');
    return ws;
  };
  const player = await connect();
  player.send(CREATE);
  await once(player, 'message');

  const evil = await connect();
  const answer = once(evil, 'message');
  evil.send(`{"v":${PROTOCOL_VERSION},"t":"join","code":{"toString":null,"valueOf":null}}`);
  const [{ data }] = (await answer) as [{ data: string }];
  expect(JSON.parse(data)).toEqual({ t: 'error', reason: 'bad-request' });
  await once(player, 'message');
  expect(player.readyState).toBe(WebSocket.OPEN);
  player.close();
  evil.close();
});

it.concurrent('a client that never reads the replies does not use up the memory nor end the games of others', async (test) => {
  // Little memory, so that piling up replies ends the process in seconds.
  const { next } = start(test, 0, ['--max-old-space-size=64']);
  const first = await next();
  if (first.event !== 'start') throw new Error(`unexpected first event: ${first.event}`);
  const player = new WebSocket(`ws://127.0.0.1:${first.port}/ws`);
  await once(player, 'open');
  player.send(CREATE);
  await once(player, 'message');

  // By hand: a WebSocket client always reads. Without a 'data' listener, nothing takes the replies off the socket.
  const mute = connectTcp(first.port, '127.0.0.1');
  mute.on('error', () => {});
  mute.write(HANDSHAKE);
  // One masked text frame that says `x`, which is not a command.
  const frame = Buffer.from([0x81, 0x81, 0, 0, 0, 0, 0x78]);
  const chunk = Buffer.concat(Array.from({ length: 10_000 }, () => frame));
  const closed = new Promise((resolve) => mute.once('close', resolve));
  for (let i = 0; i < 100 && !mute.destroyed; i++)
    if (!mute.write(chunk)) await Promise.race([new Promise((resolve) => mute.once('drain', resolve)), closed]);

  const health = await fetch(`http://127.0.0.1:${first.port}/health`);
  expect(await health.json()).toEqual({ ok: true, rooms: 1 });
  await once(player, 'message');
  mute.destroy();
  player.close();
}, 20_000);

it.concurrent('logs an error and exits when the port is taken', async (test) => {
  const holder = createServer().listen(0, '127.0.0.1');
  await once(holder, 'listening');
  const { port } = holder.address() as AddressInfo;
  const { child, next } = start(test, port);
  const event = await next();
  expect(event).toMatchObject({ event: 'error', message: expect.stringContaining(`port ${port} is already in use`) });
  if (child.exitCode === null) await once(child, 'exit');
  expect(child.exitCode).toBe(1);
  holder.close();
});

it.concurrent('on SIGTERM tells the players before ending, without waiting for those who never answer', async (test) => {
  const { child, next } = start(test, 0);
  const first = await next();
  if (first.event !== 'start') throw new Error(`unexpected first event: ${first.event}`);
  const player = new WebSocket(`ws://127.0.0.1:${first.port}/ws`);
  await once(player, 'open');
  const texts: string[] = [];
  player.addEventListener('message', ({ data }) => typeof data === 'string' && texts.push(data));
  player.send(CREATE);
  await once(player, 'message');
  const mute = connectTcp(first.port, '127.0.0.1');
  mute.on('error', () => {});
  mute.write(HANDSHAKE);
  await once(mute, 'data');

  const closed = once(player, 'close');
  const exited = once(child, 'exit');
  const asked = performance.now();
  child.kill('SIGTERM');
  await closed;
  expect(JSON.parse(texts.at(-1)!)).toEqual({ t: 'error', reason: 'restarting' });
  expect(await exited).toEqual([0, null]);
  expect(performance.now() - asked).toBeLessThan(4000);
  mute.destroy();
});
