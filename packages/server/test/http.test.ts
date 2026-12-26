import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { createGameServer } from '../src/http.ts';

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
    behindProxy,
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
