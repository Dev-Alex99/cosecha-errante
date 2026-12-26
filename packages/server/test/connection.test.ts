import { once } from 'node:events';
import { connect, type AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { Connection, MAX_PENDING, type Socket } from '../src/connection.ts';
import { createGameServer } from '../src/http.ts';

/** A socket whose other side reads nothing. */
class Stuck implements Socket {
  bufferedAmount = 0;
  calls: string[] = [];
  send(data: string | Uint8Array): void {
    this.calls.push('send');
    this.bufferedAmount += data.length;
  }
  ping(): void {
    this.calls.push('ping');
  }
  close(): void {
    this.calls.push('close');
  }
  terminate(): void {
    this.calls.push('terminate');
  }
  removeAllListeners(): void {}
}

describe('a connection that is not read', () => {
  it.each([
    ['small messages', 'x'.repeat(50)],
    ['snapshots', new Uint8Array(1500)],
    ['one that does not fit', new Uint8Array(MAX_PENDING + 1)],
  ])('is cut before %s pile up past the cap', (_, data) => {
    const socket = new Stuck();
    const connection = new Connection(socket, 'x');
    for (let i = 0; i < 5000 && !socket.calls.includes('terminate'); i++) connection.write(data);
    expect(socket.calls.at(-1)).toBe('terminate');
    expect(socket.bufferedAmount).toBeLessThanOrEqual(MAX_PENDING);
  });

  it('is cut instead of asked again whether it is alive', () => {
    const socket = new Stuck();
    socket.bufferedAmount = MAX_PENDING;
    new Connection(socket, 'x').ping();
    expect(socket.calls).toEqual(['terminate']);
  });

  it('is cut when writing to it throws, and whoever writes does not notice', () => {
    const socket = new Stuck();
    socket.send = () => {
      throw new Error('broken connection');
    };
    new Connection(socket, 'x').write('hello');
    expect(socket.calls).toEqual(['terminate']);
  });
});

it('a client that only pings, and reads no answer, is cut too', { timeout: 30_000 }, async () => {
  let closed = false;
  const { http, wss } = createGameServer(
    { rooms: new Map(), onText: () => {}, onBinary: () => {}, onClose: () => (closed = true) },
    '',
  );
  http.listen(0, '127.0.0.1');
  await once(http, 'listening');
  const mute = connect((http.address() as AddressInfo).port, '127.0.0.1');
  mute.on('error', () => {});
  mute.write(
    'GET /ws HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
      'Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: AAAAAAAAAAAAAAAAAAAAAA==\r\n\r\n',
  );
  // Each ping carries the most data it can, and the answer has to repeat it.
  const ping = Buffer.concat([Buffer.from([0x89, 0xfd]), Buffer.alloc(129)]);
  const pings = Buffer.concat(Array<Buffer>(500).fill(ping));
  let most = 0;
  for (let sent = 0; sent < 60e6 && !closed; sent += pings.length) {
    if (!mute.write(pings)) await Promise.race([once(mute, 'drain'), once(mute, 'close')]).catch(() => {});
    for (const ws of wss.clients) most = Math.max(most, ws.bufferedAmount);
  }
  await expect.poll(() => closed, { timeout: 5000 }).toBe(true);
  expect(most).toBeLessThanOrEqual(MAX_PENDING);
  mute.destroy();
  wss.close();
  http.close();
});

it(
  'on a real network, a client that stops reading is cut whatever the rooms send it',
  { timeout: 20_000 },
  async () => {
    let sent = 0,
      closed = false;
    const { http, wss } = createGameServer(
      {
        rooms: new Map(),
        onText: (client) => {
          // Far more than the system keeps for a socket. Without the cap, all of it would stay in this process.
          const timer = setInterval(() => {
            for (let i = 0; i < 100 && !closed && sent < 200e6; i++) {
              client.write('x'.repeat(10_000));
              sent += 10_000;
            }
            if (closed || sent >= 200e6) clearInterval(timer);
          }, 1);
        },
        onBinary: () => {},
        onClose: () => (closed = true),
      },
      '',
    );
    http.listen(0, '127.0.0.1');
    await once(http, 'listening');
    const mute = connect((http.address() as AddressInfo).port, '127.0.0.1');
    mute.on('error', () => {});
    mute.write(
      'GET /ws HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
        'Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: AAAAAAAAAAAAAAAAAAAAAA==\r\n\r\n',
    );
    mute.write(Buffer.from([0x81, 0x81, 0, 0, 0, 0, 0x78]));
    await expect.poll(() => closed, { timeout: 10_000 }).toBe(true);
    expect(sent).toBeLessThan(200e6);
    mute.destroy();
    wss.close();
    http.close();
  },
);
