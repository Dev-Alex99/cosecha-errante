import { readdirSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Browser } from 'puppeteer-core';
import { BIOME_PACKS, PACKS } from '../../packages/client/src/art/drawing.ts';
import { OF_THE_SCENE, WITH_MENU } from '../../packages/client/src/coming.ts';
import { OCCASIONS, type Occasion } from '../../packages/client/src/sound/sounds.ts';
import { readManifest } from '../sonidos/manifest.ts';
import { comesBack, unwatched } from '../ver/browser.ts';
import { PART_NAMES, type Measures, type PartName } from './budgets.ts';

const ART = /^\.(png|webp|avif|jpg|svg|json)$/;
const AUDIO = /^\.(ogg|opus|mp3|m4a|webm|wav)$/;

/** For all the drawings and sounds to arrive, in ms. */
const PATIENCE = 20_000;

/** Those that come in a game, each one before its moment: here, all of them, because whoever plays alone keeps them. */
const LATER = [...PACKS.slice(1), ...BIOME_PACKS].filter((name) => !OF_THE_SCENE.some((one) => one === name));
/** What no game asks for, but the scene that opens it the first time. */
const SCENE: readonly string[] = ['entrance', ...OF_THE_SCENE];

/** Files of sounds that are asked for as soon as a game starts, and those that are only for some games. */
const AT_FIRST: readonly Occasion[] = ['menu', 'game', 'day'],
  RARE: readonly Occasion[] = ['boss', 'fury', 'return', 'ember', 'hunger'];
const NAMES: Readonly<Record<Occasion, string>> = {
  menu: 'menú',
  entrance: 'escena de entrada',
  game: 'partida',
  end: 'final',
  boss: 'Reina',
  fury: 'Reina sin vestido',
  return: 'falso amanecer',
  ember: 'Rescoldo',
  hunger: 'Hambre Blanca',
  village: 'pueblo',
  day: 'día',
  night: 'noche',
};

/** The code that arrives apart: a file for each part. */
const PARTS = readdirSync(join(import.meta.dirname, '../../packages/client/src/parts')).map((file) =>
  file.replace(/\.ts$/, ''),
);
/** Those that come with the menu. */
const AT_ONCE = ['play', 'solo', ...WITH_MENU];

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
  const parts = new Map<PartName, number>();
  const paths = new Map<string, string>();
  const problems: string[] = [];
  const window = await browser.createBrowserContext();
  const page = await comesBack(await unwatched(await window.newPage()));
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
    // The drawings of a pack are two files: a picture and what is written about it.
    const file = nameOf(path),
      part = PART_NAMES.find((name) => name === `part:${file}`);
    if (type === 'code' && part) {
      parts.set(part, (parts.get(part) ?? 0) + bytes / 1000);
      return;
    }
    kB[type] += bytes / 1000;
    const sizes = type === 'art' ? packs : sounds;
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
  const until = async (arrived: () => boolean): Promise<void> => {
    const limit = performance.now() + PATIENCE;
    while (!arrived() && problems.length === 0 && performance.now() < limit) await sleep(50);
    await page.waitForNetworkIdle({ idleTime: 300 });
  };
  try {
    await cdp.send('Network.enable');
    await page.goto(url, { waitUntil: 'networkidle0' });
    await page.waitForSelector('#stage canvas', { timeout: 10_000 });
    const without = PARTS.filter((name) => !PART_NAMES.some((one) => one === `part:${name}`));
    if (without.length > 0) problems.push(`${without.join(', ')}: es una parte del código sin presupuesto`);
    // They are asked for once the menu is seen, and the sound asks then for its first file.
    const lacks = (names: readonly string[]): string[] =>
      names.filter((name) => !parts.has(`part:${name}` as PartName));
    await until(() => lacks(AT_ONCE).length === 0 && kB.audio > 0);
    const { art, code } = kB;
    const initial = code + art + kB.audio + [...parts.values()].reduce((sum, size) => sum + size, 0);
    const requests = new Set(paths.values()).size;
    await page.click('#solo');
    // They come one after another, and a slow machine takes its time to decode each one: a quiet network is not the end.
    const files = Object.entries(readManifest()?.files ?? {});
    const arrive = async (occasions: readonly Occasion[], drawings: readonly string[], told = false): Promise<void> => {
      const missing = (): string[] => [
        ...lacks(PARTS.filter((name) => told || !SCENE.includes(name))),
        ...drawings.filter((name) => !packs.has(name)),
        ...files.flatMap(([file, occasion]) => (occasions.includes(occasion) && !sounds.has(file) ? file : [])),
      ];
      await until(() => missing().length === 0);
      if (missing().length > 0) problems.push(`no han llegado ${missing().join(', ')}`);
    };
    await arrive(AT_FIRST, LATER);
    // Nobody plays here until the night falls or the boss comes. What would be heard then is asked for now, in the same
    // format.
    const format = extname([...paths.values()].find((path) => AUDIO.test(extname(path))) ?? '');
    const rest = readdirSync(join(dist, 'assets')).filter(
      (name) =>
        (extname(name) === format && files.some(([file]) => file === nameOf(name) && !sounds.has(file))) ||
        // Whoever paints apart asks for its own code, and the page does not see it.
        /^worker-.*\.js$/.test(name) ||
        // Nor does this page tell the scene: whoever comes back has already seen it.
        (SCENE.includes(nameOf(name)) && /\.(js|json|webp)$/.test(name)),
    );
    await page.evaluate((all) => all.forEach((name) => void fetch(`/assets/${name}`, { cache: 'reload' })), rest);
    await arrive(OCCASIONS, [...LATER, ...OF_THE_SCENE], true);
    if (problems.length > 0) throw new Error(`el build de producción falla: ${problems[0]}`);
    const when = new Map(files);
    const weigh = (counts: (occasion: Occasion | undefined) => boolean): number =>
      [...sounds].reduce((sum, [file, size]) => sum + (counts(when.get(file)) ? size : 0), 0);
    const heardIn = (occasions: readonly Occasion[]): number =>
      weigh((one) => one !== undefined && occasions.includes(one));
    const each = (occasions: readonly Occasion[]): string =>
      occasions.map((occasion) => `${NAMES[occasion]} ${heardIn([occasion]).toFixed(0)}`).join(' · ');
    const usual = OCCASIONS.filter((occasion) => !RARE.includes(occasion));
    const later = LATER.map((name) => ({ name, size: packs.get(name)! }));
    return {
      code: { value: code },
      playable: { value: code + (parts.get('part:play') ?? NaN) },
      ...Object.fromEntries(PART_NAMES.map((name) => [name, { value: parts.get(name) ?? NaN }])),
      art: { value: art },
      pack: {
        value: Math.max(...later.map(({ size }) => size)),
        note: later.map(({ name, size }) => `${name} ${size.toFixed(1)}`).join(' · '),
      },
      scene: {
        value: OF_THE_SCENE.reduce((sum, name) => sum + packs.get(name)!, 0),
        note: OF_THE_SCENE.map((name) => `${name} ${packs.get(name)!.toFixed(1)}`).join(' · '),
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
