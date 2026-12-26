import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { createGameServer } from '../src/http.ts';
import { mayConnect, parseOrigins } from '../src/origins.ts';

it('once the rooms close a connection, nothing else it sends reaches them', async () => {
  const received: string[] = [];
  const { http, wss } = createGameServer(
    {
      rooms: new Map(),
      onText: (client, text) => {
        received.push(text);
        client.close();
      },
      onBinary: () => received.push('binary'),
      onClose: () => {},
    },
    '',
  );
  http.listen(0, '127.0.0.1');
  await once(http, 'listening');
  const ws = new WebSocket(`ws://127.0.0.1:${(http.address() as AddressInfo).port}/ws`);
  await once(ws, 'open');
  for (const message of ['first', 'second', new Uint8Array(12)]) ws.send(message);
  await once(ws, 'close');
  wss.close();
  http.close();
  expect(received).toEqual(['first']);
});

it.each([
  [true, '203.0.113.7'],
  // Without a proxy the visitor writes that header, so it proves nothing.
  [false, '127.0.0.1'],
])('behind a proxy (%s), the visitor counts as %s', async (behindProxy, expected) => {
  const seen: string[] = [];
  const { http, wss } = createGameServer(
    { rooms: new Map(), onText: () => {}, onBinary: (client) => void seen.push(client.address), onClose: () => {} },
    '',
    { behindProxy },
  );
  http.listen(0, '127.0.0.1');
  await once(http, 'listening');
  const ws = new WebSocket(`ws://127.0.0.1:${(http.address() as AddressInfo).port}/ws`, {
    headers: { 'x-forwarded-for': '198.51.100.1, 203.0.113.7' },
  });
  await once(ws, 'open');
  ws.send(new Uint8Array(12));
  await expect.poll(() => seen).toEqual([expected]);
  ws.terminate();
  wss.close();
  http.close();
});

it('keeps whoever answers its calls, and cuts whoever sends something too big for the game', async () => {
  const server = createGameServer({ rooms: new Map(), onText: () => {}, onBinary: () => {}, onClose: () => {} }, '');
  const { http, wss } = server;
  http.listen(0, '127.0.0.1');
  await once(http, 'listening');
  const ws = new WebSocket(`ws://127.0.0.1:${(http.address() as AddressInfo).port}/ws`);
  await once(ws, 'open');
  for (let i = 0; i < 3; i++) {
    const called = once(ws, 'ping');
    server.checkAlive();
    await called;
    // The answer travels before whatever this side sends next.
    const heard = once([...wss.clients][0], 'message');
    ws.send('x'.repeat(1024));
    await heard;
  }
  expect(ws.readyState).toBe(WebSocket.OPEN);
  ws.send('x'.repeat(1025));
  const [code] = (await once(ws, 'close')) as [number];
  expect(code).toBe(1009);
  wss.close();
  http.close();
});

describe('which pages may play', () => {
  const allowed = parseOrigins('https://games.example, https://other.example:8443');

  it.each([
    // The page this server gives, also behind a proxy that takes care of https.
    ['http://localhost:8787', 'localhost:8787', true],
    ['https://play.example', 'play.example', true],
    ['https://play.example', 'PLAY.example', true],
    ['https://games.example', 'play.example', true],
    ['https://other.example:8443', 'play.example', true],
    // Not a browser.
    [undefined, 'play.example', true],
    ['https://evil.example', 'play.example', false],
    ['http://localhost:3000', 'localhost:8787', false],
    ['http://games.example', 'play.example', false],
    ['https://other.example', 'play.example', false],
    ['https://games.example.evil.example', 'play.example', false],
    ['https://play.example.evil.example', 'play.example', false],
    ['https://evil.example/play.example', 'play.example', false],
    ['https://play.example@evil.example', 'play.example', false],
    // Files and sandboxed frames of any site.
    ['null', 'play.example', false],
    ['null', 'null', false],
    ['', '', false],
    ['https://evil.example', undefined, false],
  ])('from %s to %s: %s', (origin, host, expected) => {
    expect(mayConnect(origin, host, allowed)).toBe(expected);
  });

  it.each(['games.example', 'https://games.example/', 'https://games.example/play', '*', 'null', 'https://*.example'])(
    'the list does not take %s, which no page would match',
    (entry) => {
      expect(() => parseOrigins(`https://ok.example,${entry}`)).toThrow('is not an origin');
    },
  );

  it('the page of another site is refused before it opens, unless the server names it', async () => {
    const connect = async (allowedOrigins?: ReadonlySet<string>): Promise<string> => {
      const rooms = { rooms: new Map(), onText: () => {}, onBinary: () => {}, onClose: () => {} };
      const { http, wss } = createGameServer(rooms, '', { allowedOrigins });
      http.listen(0, '127.0.0.1');
      await once(http, 'listening');
      const ws = new WebSocket(`ws://127.0.0.1:${(http.address() as AddressInfo).port}/ws`, {
        origin: 'https://games.example',
      });
      const result = await Promise.race([
        once(ws, 'open').then(() => 'open'),
        new Promise<string>((resolve) => ws.once('error', (error) => resolve(error.message))),
      ]);
      ws.terminate();
      wss.close();
      http.close();
      return result;
    };
    expect(await connect()).toContain('403');
    expect(await connect(allowed)).toBe('open');
  });
});
