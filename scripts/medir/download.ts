import { readdirSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Browser } from 'puppeteer-core';
import { BIOME_PACKS, PACKS } from '../../packages/client/src/art/drawing.ts';
import { OCCASIONS, type Occasion } from '../../packages/client/src/sound/sounds.ts';
import { readManifest } from '../sonidos/manifest.ts';
import { unwatched } from '../ver/browser.ts';
import type { Measures } from './budgets.ts';

const ART = /^\.(png|webp|avif|jpg|svg|json)$/;
const AUDIO = /^\.(ogg|opus|mp3|m4a|webm|wav)$/;

/** For all the drawings and sounds to arrive, in ms. */
const PATIENCE = 20_000;

/** Those that come when a game starts. The one of each biome, when the beast gets there. */
const LATER = PACKS.slice(1);

/** Files of sounds that are asked for as soon as a game starts, and those that are only for some games. */
const AT_FIRST: readonly Occasion[] = ['menu', 'game', 'day'],
  RARE: readonly Occasion[] = ['boss'];
const NAMES: Readonly<Record<Occasion, string>> = {
  menu: 'menú',
  game: 'partida',
  end: 'final',
  boss: 'jefe',
  day: 'día',
  night: 'noche',
};

/** Without what Vite adds to it. */
const nameOf = (path: string): string => basename(path).replace(/-.*/, '');

/**
 * Opens the production build as a player would and adds up what reaches the browser through the network, with the headers
 * and as the server compressed it. `dist`: where that build is.
 */
export async function measureDownload(browser: Browser, url: string, dist: string): Promise<Measures> {
  const kB = { code: 0, art: 0, audio: 0 };
  /** By the name of each file. */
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
    const file = nameOf(path),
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
    const requests = new Set(paths.values()).size;
    await page.click('#solo');
    // They come one after another, and a slow machine takes its time to decode each one: a quiet network is not the end.
    const files = Object.entries(readManifest()?.files ?? {});
    const arrive = async (occasions: readonly Occasion[], drawings: readonly string[]): Promise<void> => {
      const missing = (): string[] => [
        ...drawings.filter((name) => !packs.has(name)),
        ...files.flatMap(([file, occasion]) => (occasions.includes(occasion) && !sounds.has(file) ? file : [])),
      ];
      const limit = performance.now() + PATIENCE;
      while (missing().length > 0 && problems.length === 0 && performance.now() < limit) await sleep(50);
      await page.waitForNetworkIdle({ idleTime: 300 });
      if (missing().length > 0) problems.push(`no han llegado ${missing().join(', ')}`);
    };
    await arrive(AT_FIRST, LATER);
    const before = BIOME_PACKS.filter((name) => packs.has(name));
    if (before.length > 1) problems.push(`han llegado biomas que aún no hacían falta: ${before.join(', ')}`);
    // Nobody plays here until the night falls, the boss comes or the beast gets to another biome. What the game would ask for then is asked for now, in
    // the same format.
    const format = extname([...paths.values()].find((path) => AUDIO.test(extname(path))) ?? '');
    const rest = readdirSync(join(dist, 'assets')).filter(
      (name) =>
        (extname(name) === format && files.some(([file]) => file === nameOf(name) && !sounds.has(file))) ||
        (ART.test(extname(name)) && BIOME_PACKS.some((pack) => pack === nameOf(name) && !packs.has(pack))),
    );
    await page.evaluate((all) => all.forEach((name) => void fetch(`/assets/${name}`)), rest);
    await arrive(OCCASIONS, [...LATER, ...BIOME_PACKS]);
    if (problems.length > 0) throw new Error(`el build de producción falla: ${problems[0]}`);
    const when = new Map(files);
    const weigh = (counts: (occasion: Occasion | undefined) => boolean): number =>
      [...sounds].reduce((sum, [file, size]) => sum + (counts(when.get(file)) ? size : 0), 0);
    const heardIn = (occasions: readonly Occasion[]): number =>
      weigh((one) => one !== undefined && occasions.includes(one));
    const each = (occasions: readonly Occasion[]): string =>
      occasions.map((occasion) => `${NAMES[occasion]} ${heardIn([occasion]).toFixed(0)}`).join(' · ');
    const usual = OCCASIONS.filter((occasion) => !RARE.includes(occasion));
    const later = [...LATER, ...BIOME_PACKS].map((name) => ({ name, size: packs.get(name)! }));
    return {
      code: { value: kB.code },
      art: { value: art },
      pack: {
        value: Math.max(...later.map(({ size }) => size)),
        note: later.map(({ name, size }) => `${name} ${size.toFixed(1)}`).join(' · '),
      },
      initial: { value: initial, note: `${requests} archivos` },
      firstNight: { value: heardIn(['menu', 'game']), note: each(['menu', 'game']) },
      audio: { value: heardIn(usual), note: each(usual) },
      // Also what nobody has said when it is needed.
      rareAudio: { value: weigh((one) => one === undefined || RARE.includes(one)), note: each(RARE) },
    };
  } finally {
    await window.close();
  }
}
