import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { expect, it } from 'vitest';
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
