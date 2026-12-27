import { once } from 'node:events';
import { connect, type AddressInfo } from 'node:net';
import type { IncomingMessage } from 'node:http';
import { describe, expect, it } from 'vitest';
import { addressReader } from '../src/address.ts';
import { createGameServer } from '../src/http.ts';
import type { LogEvent } from '../src/log.ts';

const PLAYER = '203.0.113.7';
const FORGED = '198.51.100.1';

/** Whom the server counts for a request with those headers, as Node gives them, and what it warns about. */
function read(
  { header = '', proxies = '' }: { header?: string; proxies?: string },
  peer: string | undefined,
  ...requests: Record<string, string[]>[]
): { counted: string[]; warnings: string[] } {
  const warnings: string[] = [];
  const addressOf = addressReader(header, proxies, (e: LogEvent) => e.event === 'warning' && warnings.push(e.message));
  const counted = requests.map((headersDistinct) =>
    addressOf({ socket: { remoteAddress: peer }, headersDistinct } as unknown as IncomingMessage),
  );
  return { counted, warnings };
}

describe('nobody chooses the address they count as', () => {
  it('without configuration, no header counts', () => {
    const { counted, warnings } = read({}, PLAYER, { 'x-forwarded-for': [FORGED], 'x-real-ip': [FORGED] });
    expect(counted).toEqual([PLAYER]);
    expect(warnings).toEqual([]);
  });

  it.each([
    ['what the visitor wrote comes first', [`${FORGED}, ${PLAYER}`]],
    ['the proxy adds a line of its own', [FORGED, PLAYER]],
    ['as many as they like', [`${FORGED},,${FORGED}`, `10.0.0.1, 127.0.0.1, ${PLAYER}`]],
  ])('in a chain, only the end counts: %s', (_, lines) => {
    expect(read({ header: 'X-Forwarded-For' }, '10.0.0.1', { 'x-forwarded-for': lines })).toEqual({
      counted: [PLAYER],
      warnings: [],
    });
  });

  it.each([
    ['two lines', [FORGED, PLAYER]],
    ['a list', [`${FORGED}, ${PLAYER}`]],
    ['words', ['unknown']],
    ['almost an address', [`${FORGED}.1`]],
    ['an address inside something else', [`x ${FORGED}`]],
    ['nothing', ['']],
  ])('a header for one address counts as the proxy if it holds %s', (_, lines) => {
    const { counted, warnings } = read({ header: 'x-real-ip' }, '10.0.0.1', { 'x-real-ip': lines });
    expect(counted).toEqual(['10.0.0.1']);
    expect(warnings).toEqual([expect.stringContaining('no single address in x-real-ip')]);
  });

  it.each([
    ['', PLAYER, 'around a proxy of a private network'],
    ['192.0.2.10', '10.0.0.1', 'around a proxy with a name, from a private network'],
    ['10.1.0.0/16', '10.2.0.1', 'from another part of the network of the proxy'],
  ])('with the proxies "%s", whoever connects from %s counts as such: %s', (proxies, peer) => {
    for (const header of ['x-real-ip', 'x-forwarded-for']) {
      const { counted, warnings } = read({ header, proxies }, peer, { [header]: [FORGED] });
      expect(counted).toEqual([peer]);
      expect(warnings).toEqual([expect.stringContaining('did not come from the proxy')]);
    }
  });

  it('the other header that proxies use does not count either', () => {
    expect(read({ header: 'x-real-ip' }, '10.0.0.1', { 'x-real-ip': [PLAYER], 'x-forwarded-for': [FORGED] })).toEqual({
      counted: [PLAYER],
      warnings: [],
    });
  });
});

it.each([
  ['127.0.0.1', PLAYER, PLAYER],
  ['::1', PLAYER, PLAYER],
  // What a server that listens on every interface says of an IPv4 connection.
  ['::ffff:172.16.3.2', PLAYER, PLAYER],
  ['172.31.255.1', `${PLAYER}:4711`, PLAYER],
  ['192.168.1.1', `::ffff:${PLAYER}`, PLAYER],
  ['100.64.0.3', '2001:db8::7', '2001:db8::7'],
  ['169.254.1.1', '[2001:db8::7]:443', '2001:db8::7'],
  ['fd12::3', '[2001:db8::7]', '2001:db8::7'],
  ['fe80::1', ` ${PLAYER} `, PLAYER],
])('believes a proxy at %s that writes "%s"', (peer, written, player) => {
  const { counted, warnings } = read({ header: 'x-real-ip' }, peer, { 'x-real-ip': [written] });
  expect(counted).toEqual([player]);
  expect(warnings).toEqual([]);
});

it.each(['192.0.2.10', '192.0.2.0/24', '2001:db8::/32, 192.0.2.10/32'])(
  'believes a public proxy in "%s"',
  (proxies) => {
    expect(read({ header: 'x-real-ip', proxies }, '192.0.2.10', { 'x-real-ip': [PLAYER] }).counted).toEqual([PLAYER]);
  },
);

it.each([
  '10.0.0.0/0',
  '::/0',
  '10.0.0.0/33',
  '::1/129',
  '10.0.0.0/',
  '10.0.0.0/8/8',
  '10.0.0.0/x',
  'proxy',
  '10.0.0.1,',
  '10.0.0',
])('does not start with the proxies "%s"', (proxies) => {
  expect(() => addressReader('x-real-ip', proxies, () => {})).toThrow('is not an address or a network');
});

it('does not start with something that is not the name of a header', () => {
  expect(() => addressReader('x-real-ip, x-forwarded-for', '', () => {})).toThrow('is not the name of a header');
});

it('says that there seems to be a proxy nobody configured, once', () => {
  expect(read({}, '10.0.0.1', {}).warnings).toEqual([]);
  const chain = { 'x-forwarded-for': [PLAYER] };
  const { counted, warnings } = read({}, '10.0.0.1', {}, chain, chain);
  expect(counted).toEqual(['10.0.0.1', '10.0.0.1', '10.0.0.1']);
  expect(warnings).toEqual([expect.stringContaining('there seems to be a proxy')]);
  expect(warnings[0]).not.toContain(PLAYER);
});

it('a connection that is already gone has no address', () => {
  expect(read({ header: 'x-real-ip' }, undefined, { 'x-real-ip': [FORGED] }).counted).toEqual(['']);
});

it('on a real connection, a header sent twice proves nothing, however it is written', async () => {
  const seen: string[] = [];
  const { http, wss } = createGameServer(
    { rooms: new Map(), onText: (client) => void seen.push(client.address), onBinary: () => {}, onClose: () => {} },
    '',
    { addressOf: addressReader('X-Real-IP', '', () => {}) },
  );
  http.listen(0, '127.0.0.1');
  await once(http, 'listening');
  const visit = async (...headers: string[]): Promise<void> => {
    const before = seen.length;
    const socket = connect((http.address() as AddressInfo).port, '127.0.0.1');
    socket.write(
      ['GET /ws HTTP/1.1', 'Host: x', 'Upgrade: websocket', 'Connection: Upgrade', ...headers].join('\r\n') +
        '\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: AAAAAAAAAAAAAAAAAAAAAA==\r\n\r\n',
    );
    // One masked text frame.
    socket.write(Buffer.from([0x81, 0x81, 0, 0, 0, 0, 0x78]));
    await expect.poll(() => seen.length).toBe(before + 1);
    socket.destroy();
  };
  await visit(`X-Real-IP: ${PLAYER}`);
  await visit(`X-Real-IP: ${FORGED}`, `x-real-ip: ${PLAYER}`);
  await visit(`X_Real_IP: ${FORGED}`);
  await visit(`X-Real-IP: ${FORGED}`, `Connection: X-Real-IP`, `X-Real-IP: ${PLAYER}`);
  expect(seen).toEqual([PLAYER, '127.0.0.1', '127.0.0.1', '127.0.0.1']);
  wss.close();
  http.close();
});
