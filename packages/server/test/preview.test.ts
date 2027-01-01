import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { beforeEach, describe, expect, it, onTestFinished } from 'vitest';
import { createGameServer } from '../src/http.ts';
import { parseSite, withPreview } from '../src/preview.ts';

const SITE = 'https://game.example';
const PAGE = `<!doctype html><html><head>
    <meta
      name="description"
      content="Costs $&amp; less."
    />
    <title>Cosecha</title></head><body>${'corn '.repeat(200)}</body></html>`;
const TAG = /og:|twitter:|preview\.png/;

describe('the address of the site', () => {
  it.each(['', '  ', SITE, ` ${SITE} `, 'https://game.example:8443'])('"%s" is taken', (text) => {
    expect(parseSite(text)).toBe(text.trim());
  });

  it.each([
    'game.example',
    'http://game.example',
    `${SITE}/`,
    `${SITE}/play`,
    `${SITE}?a`,
    `${SITE}:443`,
    'https://user:word@game.example',
    'https://*.example',
    'https://a"b.example',
    'https://a&b.example',
    'https://a<b.example',
    `${SITE}, https://other.example`,
  ])('"%s" is not', (text) => {
    expect(() => parseSite(text)).toThrow('PUBLIC_ORIGIN');
  });
});

describe('the tags', () => {
  it('say what the page already says, and the whole address of the picture', () => {
    const page = withPreview(PAGE, SITE)!;
    const said = Object.fromEntries(
      [...page.matchAll(/<meta (?:property|name)="((?:og|twitter):[^"]+)" content="([^"]*)" \/>/g)].map((m) => [
        m[1],
        m[2],
      ]),
    );
    // Without `og:url`, which would take whoever is invited to a room to the menu.
    expect(said).toEqual({
      'og:type': 'website',
      'og:locale': 'es',
      'og:title': 'Cosecha',
      // As it is written there: neither escaped again nor taken for a pattern.
      'og:description': 'Costs $&amp; less.',
      'og:image': `${SITE}/preview.png`,
      'og:image:width': '1200',
      'og:image:height': '630',
      'og:image:alt': expect.stringContaining('Cosecha Errante'),
      'twitter:card': 'summary_large_image',
    });
    expect(page.replace(/<meta (property|name)="(og|twitter):[^>]+>/g, '')).toBe(PAGE);
  });

  it.each([
    ['a title', /<title>.*<\/title>/],
    ['a description', /content=/],
    ['a head', '</head>'],
  ])('are not there at all without %s', (_, piece) => {
    expect(withPreview(PAGE.replace(piece, ''), SITE)).toBeNull();
  });
});

describe('the page that the server gives', () => {
  let dist: string;
  beforeEach(() => {
    dist = mkdtempSync(join(tmpdir(), 'ce-preview-'));
    writeFileSync(join(dist, 'index.html'), PAGE);
    writeFileSync(join(dist, 'index.html.br'), brotliCompressSync(PAGE));
    writeFileSync(join(dist, 'index.html.gz'), gzipSync(PAGE));
    writeFileSync(join(dist, 'preview.png'), 'a picture');
    return () => rmSync(dist, { recursive: true, force: true });
  });

  /** Asks for it as chats do, saying that it is in another site. */
  async function ask(site: string | undefined, path: string, encoding: string, method = 'GET'): Promise<Response> {
    const rooms = { rooms: new Map(), onText: () => {}, onBinary: () => {}, onClose: () => {} };
    const { http } = createGameServer(rooms, dist, { site });
    onTestFinished(() => void http.close());
    http.listen(0, '127.0.0.1');
    await once(http, 'listening');
    return fetch(`http://127.0.0.1:${(http.address() as AddressInfo).port}${path}`, {
      method,
      headers: { 'accept-encoding': encoding, 'x-forwarded-host': 'evil.example', connection: 'close' },
    });
  }

  it.each(['br', 'gzip', 'identity'])('has them in %s, also with the room of an invitation', async (encoding) => {
    for (const path of ['/', '/index.html', '/?sala=ABCD']) {
      const answer = await ask(SITE, path, encoding);
      expect(answer.headers.get('content-encoding')).toBe(encoding === 'identity' ? null : encoding);
      expect(answer.headers.get('cache-control')).toBe('no-cache');
      expect(await answer.text()).toBe(withPreview(PAGE, SITE));
    }
  });

  it('says how long it is to whoever only asks that', async () => {
    const [whole, head] = [await ask(SITE, '/', 'identity'), await ask(SITE, '/', 'identity', 'HEAD')];
    expect(head.headers.get('content-length')).toBe(String((await whole.arrayBuffer()).byteLength));
    expect(await head.text()).toBe('');
  });

  it.each(['br', 'gzip', 'identity'])('without a site is the one that was built, in %s', async (encoding) => {
    for (const site of [undefined, '']) {
      const page = await (await ask(site, '/', encoding)).text();
      expect(page).toBe(PAGE);
      expect(page).not.toMatch(TAG);
    }
  });

  it('does not take the place of any other file', async () => {
    writeFileSync(join(dist, 'about.html'), 'corn');
    expect(await (await ask(SITE, '/about.html', 'br')).text()).toBe('corn');
  });

  it('without the picture, too', async () => {
    rmSync(join(dist, 'preview.png'));
    expect(await (await ask(SITE, '/', 'br')).text()).toBe(PAGE);
  });

  it('is still missing if nothing has been built', async () => {
    rmSync(join(dist, 'index.html'));
    expect((await ask(SITE, '/', 'br')).status).toBe(404);
  });
});
