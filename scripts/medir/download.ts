import { basename, extname } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Browser } from 'puppeteer-core';
import { PACKS } from '../../packages/client/src/art/drawing.ts';
import { readManifest } from '../sonidos/manifest.ts';
import { unwatched } from '../ver/browser.ts';
import type { Measures } from './budgets.ts';

const ART = /^\.(png|webp|avif|jpg|svg|json)$/;
const AUDIO = /^\.(ogg|opus|mp3|m4a|webm|wav)$/;

/** For all the drawings and sounds to arrive, in ms. */
const PATIENCE = 20_000;

/** The recorded sounds that come before the first loop: see `Manifest.files`. */
function filesOfFirstNight(): string[] {
  const manifest = readManifest();
  if (!manifest) return [];
  const { files, loops } = manifest;
  const loop = files.findIndex((file) => loops[file]);
  return loop < 0 ? [...files] : files.slice(0, loop);
}

/**
 * Opens the production build as a player would and adds up what reaches the browser through the network, with the headers
 * and as the server compressed it.
 */
export async function measureDownload(browser: Browser, url: string): Promise<Measures> {
  const kB = { code: 0, art: 0, audio: 0 };
  /** By the name of each file, without what Vite adds to it. */
  const packs = new Map<string, number>(),
    sounds = new Map<string, number>();
  const paths = new Map<string, string>();
  const problems: string[] = [];
  const window = await browser.createBrowserContext();
  const page = await unwatched(await window.newPage());
  page.on('pageerror', (error) => problems.push(String(error)));
  const cdp = await page.createCDPSession();
  cdp.on('Network.responseReceived', ({ requestId, response }) => {
    const { origin, pathname } = new URL(response.url);
    if (origin !== url) return;
    paths.set(requestId, pathname);
    if (response.status >= 400) problems.push(`${pathname}: ${response.status}`);
  });
  const count = (requestId: string, bytes: number): void => {
    const path = paths.get(requestId);
    if (path === undefined) return;
    const type = ART.test(extname(path)) ? 'art' : AUDIO.test(extname(path)) ? 'audio' : 'code';
    kB[type] += bytes / 1000;
    // The drawings of a pack are two files: a picture and what is written about it.
    const file = basename(path).replace(/-.*/, ''),
      sizes = type === 'art' ? packs : sounds;
    if (type !== 'code') sizes.set(file, (sizes.get(file) ?? 0) + bytes / 1000);
  };
  // The whole size is only known at the end. A file asked for in parts counts once for each part.
  cdp.on('Network.loadingFinished', ({ requestId, encodedDataLength }) => count(requestId, encodedDataLength));
  const received = new Map<string, number>();
  cdp.on('Network.dataReceived', ({ requestId, encodedDataLength }) => {
    received.set(requestId, (received.get(requestId) ?? 0) + encodedDataLength);
  });
  cdp.on('Network.loadingFailed', ({ requestId, errorText, canceled }) => {
    // The browser drops the rest of a sound when it jumps to another part, but what came had travelled.
    if (canceled) count(requestId, received.get(requestId) ?? 0);
    else if (paths.has(requestId)) problems.push(`${paths.get(requestId)}: ${errorText}`);
  });
  try {
    await cdp.send('Network.enable');
    await page.goto(url, { waitUntil: 'networkidle0' });
    await page.waitForSelector('#stage canvas', { timeout: 10_000 });
    const initial = kB.code + kB.art + kB.audio,
      { art } = kB;
    const files = new Set(paths.values()).size;
    await page.click('#solo');
    // They come one after another, and a slow machine takes its time to decode each one: a quiet network is not the end.
    const missing = (): string[] => [
      ...PACKS.filter((name) => !packs.has(name)),
      ...(readManifest()?.files ?? []).filter((file) => !sounds.has(file)),
    ];
    const limit = performance.now() + PATIENCE;
    while (missing().length > 0 && problems.length === 0 && performance.now() < limit) await sleep(50);
    await page.waitForNetworkIdle({ idleTime: 300 });
    if (missing().length > 0) problems.push(`no han llegado ${missing().join(', ')}`);
    if (problems.length > 0) throw new Error(`el build de producción falla: ${problems[0]}`);
    const later = PACKS.slice(1).map((name) => ({ name, size: packs.get(name)! }));
    return {
      code: { value: kB.code },
      art: { value: art },
      pack: {
        value: Math.max(...later.map(({ size }) => size)),
        note: later.map(({ name, size }) => `${name} ${size.toFixed(1)}`).join(' · '),
      },
      initial: { value: initial, note: `${files} archivos` },
      firstNight: { value: filesOfFirstNight().reduce((sum, file) => sum + (sounds.get(file) ?? 0), 0) },
      audio: { value: kB.audio },
    };
  } finally {
    await window.close();
  }
}
