import { once } from 'node:events';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import {
  request,
  type IncomingHttpHeaders,
  type IncomingMessage,
  type OutgoingHttpHeaders,
  type Server,
} from 'node:http';
import { connect, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { brotliCompressSync, brotliDecompressSync, gunzipSync, gzipSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createGameServer } from '../src/http.ts';
import { parseRange } from '../src/static.ts';

const CODE = 'export const harvest = "corn";\n'.repeat(50);
const PAGE = '<!doctype html><title>Cosecha</title>'.repeat(20);
const SOUND = Buffer.from(Array.from({ length: 1000 }, (_, i) => i % 256));
const SECRET = 'nobody may read this';

let root: string, server: Server;
beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), 'ce-static-'));
  const write = (path: string, data: string | Buffer, compressed = true): void => {
    writeFileSync(join(root, path), data);
    if (!compressed) return;
    writeFileSync(join(root, `${path}.br`), brotliCompressSync(data));
    writeFileSync(join(root, `${path}.gz`), gzipSync(data));
  };
  for (const dir of ['dist/assets', 'dist-other']) mkdirSync(join(root, dir), { recursive: true });
  write('dist/index.html', PAGE);
  write('dist/assets/index-B-8_rqn0.js', CODE);
  write('dist/assets/music-aNWaXnCO.webm', SOUND, false);
  for (const name of ['atlas-aNWaXnCO.webp', 'music-aNWaXnCO.m4a', 'plain.png'])
    write(`dist/assets/${name}`, SOUND, false);
  write('secret.txt', SECRET);
  write('dist-other/app.js', SECRET);
  ({ http: server } = createGameServer(
    { rooms: new Map(), onText: () => {}, onBinary: () => {}, onClose: () => {} },
    join(root, 'dist'),
  ));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
});
afterAll(() => {
  server.close();
  rmSync(root, { recursive: true, force: true });
});

interface Answer {
  status: number;
  headers: IncomingHttpHeaders;
  body: Buffer;
}

/** Sends the path as it is: `fetch` would resolve the `..` before sending it. */
async function get(path: string, headers: OutgoingHttpHeaders = {}, method = 'GET'): Promise<Answer> {
  const { port } = server.address() as AddressInfo;
  const call = request({ host: '127.0.0.1', port, path, method, headers, agent: false }).end();
  const [answer] = (await once(call, 'response')) as [IncomingMessage];
  const chunks: Buffer[] = [];
  for await (const chunk of answer) chunks.push(chunk as Buffer);
  return { status: answer.statusCode!, headers: answer.headers, body: Buffer.concat(chunks) };
}

const JS = '/assets/index-B-8_rqn0.js';
const WEBM = '/assets/music-aNWaXnCO.webm';

describe('compressed files', () => {
  it.each([
    ['gzip, deflate, br, zstd', 'br'],
    ['gzip, deflate', 'gzip'],
    ['br;q=0, gzip', 'gzip'],
    ['br;q=0.1, gzip;q=0.9', 'gzip'],
    ['*', 'br'],
    ['GZIP', 'gzip'],
    ['deflate', undefined],
    ['br;q=0, gzip;q=0', undefined],
    ['', undefined],
  ])('whoever accepts "%s" gets %s', async (accepted, encoding) => {
    const { status, headers, body } = await get(JS, { 'accept-encoding': accepted });
    expect([status, headers['content-encoding'], headers['content-type']]).toEqual([200, encoding, 'text/javascript']);
    expect(headers['content-length']).toBe(String(body.length));
    // Or a cache in between would give the compressed file to whoever cannot read it.
    expect(headers.vary).toBe('accept-encoding');
    const read = encoding === 'br' ? brotliDecompressSync : encoding === 'gzip' ? gunzipSync : (b: Buffer) => b;
    expect(read(body).toString()).toBe(CODE);
  });

  it('HEAD says the same without the file', async () => {
    const accepted = { 'accept-encoding': 'br' };
    const [{ headers }, head] = [await get(JS, accepted), await get(JS, accepted, 'HEAD')];
    expect(head.body).toHaveLength(0);
    for (const name of ['content-length', 'content-encoding', 'content-type', 'cache-control'])
      expect(head.headers[name]).toBe(headers[name]);
  });
});

describe('what the browser keeps', () => {
  it.each([
    [JS, 'public, max-age=31536000, immutable'],
    [WEBM, 'public, max-age=31536000, immutable'],
    ['/', 'no-cache'],
    ['/index.html', 'no-cache'],
    ['/index.html?sala=ABCD', 'no-cache'],
    // The folder of the request is not the one of the file.
    ['/assets/../index.html', 'no-cache'],
    ['/assets/..%2findex.html', 'no-cache'],
    // Without a fingerprint, the next version will have the same name.
    ['/assets/plain.png', 'no-cache'],
  ])('%s: %s', async (path, expected) => {
    const { status, headers } = await get(path, { 'accept-encoding': 'br' });
    expect([status, headers['cache-control']]).toEqual([200, expected]);
  });
});

describe('sound and pictures', () => {
  it.each([
    [WEBM, 'audio/webm'],
    ['/assets/music-aNWaXnCO.m4a', 'audio/mp4'],
    ['/assets/atlas-aNWaXnCO.webp', 'image/webp'],
  ])('%s goes as it is, as %s', async (path, type) => {
    const { headers, body } = await get(path, { 'accept-encoding': 'gzip, br' });
    expect(headers).toMatchObject({ 'content-type': type, 'accept-ranges': 'bytes', 'content-length': '1000' });
    expect(headers['content-encoding']).toBeUndefined();
    expect(body.equals(SOUND)).toBe(true);
  });

  it('can be asked for in parts', async () => {
    const { status, headers, body } = await get(WEBM, { range: 'bytes=100-299' });
    expect(status).toBe(206);
    expect(headers).toMatchObject({ 'content-range': 'bytes 100-299/1000', 'content-length': '200' });
    expect(body.equals(SOUND.subarray(100, 300))).toBe(true);
    const end = await get(WEBM, { range: 'bytes=-1' });
    expect([end.status, end.headers['content-range'], [...end.body]]).toEqual([206, 'bytes 999-999/1000', [231]]);
  });

  it('a part that starts after the end is refused, saying the size', async () => {
    const { status, headers, body } = await get(WEBM, { range: 'bytes=1000-' });
    expect([status, headers['content-range'], body.length]).toEqual([416, 'bytes */1000', 0]);
  });

  it('a part of another version is never given', async () => {
    const { status, body } = await get(WEBM, { range: 'bytes=5-9', 'if-range': '"old"' });
    expect([status, body.length]).toEqual([200, 1000]);
  });

  it('a compressed file is never cut', async () => {
    const { status, headers, body } = await get(JS, { range: 'bytes=0-9', 'accept-encoding': 'br' });
    expect([status, headers['accept-ranges'], brotliDecompressSync(body).toString()]).toEqual([200, undefined, CODE]);
  });

  it.each<[string | undefined, number, ReturnType<typeof parseRange>]>([
    [undefined, 10, undefined],
    ['bytes=0-', 10, [0, 9]],
    ['bytes=9-9', 10, [9, 9]],
    ['bytes=3-999999999999999999999', 10, [3, 9]],
    ['bytes=-3', 10, [7, 9]],
    ['bytes=-30', 10, [0, 9]],
    ['bytes=-0', 10, null],
    ['bytes=10-', 10, null],
    ['bytes=0-', 0, null],
    ['bytes=-5', 0, null],
    ['bytes=5-2', 10, undefined],
    ['bytes=-', 10, undefined],
    ['bytes=0-1,4-5', 10, undefined],
    ['bytes=0x1-5', 10, undefined],
    ['lines=0-1', 10, undefined],
  ])('%s of %i bytes is %j', (header, size, expected) => {
    expect(parseRange(header, size)).toEqual(expected);
  });
});

describe('nothing outside the build', () => {
  const PATHS = [
    '/../secret.txt',
    '/..%2fsecret.txt',
    '/..%2Fsecret.txt',
    '/%2e%2e/secret.txt',
    '/%2e%2e%2fsecret.txt',
    '/.%2e/secret.txt',
    '//../secret.txt',
    '/./../secret.txt',
    '/assets/../../secret.txt',
    '/assets/..%2f..%2fsecret.txt',
    '/assets/%2e%2e/%2e%2e/secret.txt',
    '/nothing/..%2f..%2fsecret.txt',
    // The compressed copy asked for by its own name.
    '/..%2fsecret.txt.br',
    '/..%2fsecret.txt.gz',
    // A folder whose name starts like the one of the build.
    '/../dist-other/app.js',
    '/..%2fdist-other%2fapp.js',
    // Decoded twice, with the separator of Windows, with overlong UTF-8 and cut by a null.
    '/%252e%252e%252fsecret.txt',
    '/..%5csecret.txt',
    '/%c0%ae%c0%ae/secret.txt',
    '/..%2fsecret.txt%00',
    '/..%2fsecret.txt%00.js',
    '/index.html%00',
    // Longer than any name can be.
    `/${'a'.repeat(5000)}`,
    // Folders, and the build itself.
    '/..',
    '/%2e%2e',
    '/assets',
    '/assets/',
    '/%2e',
  ];

  it.each(PATHS.flatMap((path) => ['br', 'gzip', ''].map((encoding) => [path, encoding])))(
    '%s, accepting "%s"',
    async (path, encoding) => {
      const { status, headers, body } = await get(path, { 'accept-encoding': encoding, range: 'bytes=0-5' });
      expect([400, 404]).toContain(status);
      expect(headers['content-encoding']).toBeUndefined();
      expect(['', 'No encontrado']).toContain(body.toString());
    },
  );

  it('the paths that are refused do exist', async () => {
    // Otherwise, the ones above would prove nothing: a server without the check does give them.
    const open = createGameServer(
      { rooms: new Map(), onText: () => {}, onBinary: () => {}, onClose: () => {} },
      root,
    ).http.listen(0, '127.0.0.1');
    await once(open, 'listening');
    const { port } = open.address() as AddressInfo;
    const answers = await Promise.all(
      ['secret.txt', 'secret.txt.br', 'dist-other/app.js'].map((path) => fetch(`http://127.0.0.1:${port}/${path}`)),
    );
    expect(answers.map((answer) => answer.status)).toEqual([200, 200, 200]);
    open.close();
    open.closeAllConnections();
  });
});

it('whoever leaves in the middle of a file does not end the server', async () => {
  writeFileSync(join(root, 'dist/assets/long-aNWaXnCO.webm'), Buffer.alloc(8_000_000));
  const { port } = server.address() as AddressInfo;
  for (let i = 0; i < 20; i++) {
    const socket = connect(port, '127.0.0.1');
    socket.write('GET /assets/long-aNWaXnCO.webm HTTP/1.1\r\nHost: x\r\n\r\n');
    await once(socket, 'data');
    socket.destroy();
  }
  expect((await get(JS)).status).toBe(200);
});
