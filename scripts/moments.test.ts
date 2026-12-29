import type { HTTPRequest } from 'puppeteer-core';
import { afterAll, beforeAll, describe, test } from 'vitest';
import { DAY_TICKS, NIGHT_TICKS, type World } from '../packages/shared/src/index.ts';
import type { OpenBrowser } from './ver/browser.ts';
import { Live, loaded } from './ver/live.ts';
import { sharedBrowser, sharedClient } from './ver/shared.ts';

/** The recorded sounds, each one asked for when the game is about to need it. */

let opened: OpenBrowser, dist: string;
beforeAll(async () => {
  dist = await sharedClient();
  opened = await sharedBrowser();
}, 60_000);
afterAll(() => opened.close());

const SOUND = /\/(\w+)-[^/]*\.(webm|m4a)$/;
/** What the farm asks for by day, in order. */
const BY_DAY = ['start', 'night', 'calm', 'meadow'];

interface Road {
  live: Live;
  /** The files that the page has asked for, in order. */
  asked: string[];
  /** What happens with the next ones. Without it, they go on as usual. */
  meet: (what: (file: string, request: HTTPRequest) => void) => void;
  /** Those that are here. */
  here: () => Promise<string[]>;
  /** How loud a loop is before it is mixed, or all the music as it is heard: 0 is silence. */
  level: (what: string) => Promise<number>;
  /** Hurries the clock of a game: the next step is there. */
  jump: (world: World, part: number) => void;
}

const it = test.extend<{ road: Road }>({
  road: async ({ onTestFinished }, use) => {
    const live = new Live(opened.browser, dist);
    onTestFinished(() => live.close());
    const asked: string[] = [];
    let handle = (_: string, request: HTTPRequest): void => void request.continue();
    await live.open(async (page) => {
      await page.setRequestInterception(true);
      page.on('request', (request) => {
        const file = SOUND.exec(request.url())?.[1];
        if (!file) {
          void request.continue();
          return;
        }
        asked.push(file);
        handle(file, request);
      });
    });
    const { page } = live;
    await use({
      live,
      asked,
      meet: (what) => (handle = what),
      here: () =>
        page.evaluate(() => {
          const { buffers, reels } = window.__ce!.sound.library;
          return [...buffers.keys(), ...reels.keys()].filter((file) => file !== 'synth' && file !== 'stand-in');
        }),
      level: (what) =>
        page.evaluate((name) => {
          const { library, player } = window.__ce!.sound;
          const mixer = player['mixer'];
          const loop = mixer?.['loops'].find((one) => one.loop === library.loops[name]);
          const node = name === 'music' ? mixer?.['volumes'].music : loop?.gain;
          if (!node) return 0;
          const ears = ((window as unknown as { ears?: Map<AudioNode, AnalyserNode> }).ears ??= new Map());
          let ear = ears.get(node);
          if (!ear) ears.set(node, (ear = new AnalyserNode(node.context, { fftSize: 32_768 })));
          node.connect(ear);
          const wave = new Float32Array(ear.fftSize);
          ear.getFloatTimeDomainData(wave);
          return wave.reduce((top, x) => Math.max(top, Math.abs(x)), 0);
        }, what),
      jump: (world, part) => {
        world.clock = Math.round(part * (world.night ? NIGHT_TICKS : DAY_TICKS));
        world.food = 100;
      },
    });
  },
});
/** Nobody could hear less. */
const HEARD = 0.001;

describe.concurrent('the sounds of each moment', { timeout: 60_000 }, () => {
  it('over a slow network come in their order, are heard as soon as they are here, and never come twice', async ({
    expect,
    road,
  }) => {
    const { live, asked, here, level, jump } = road;
    const { page } = live;
    const cdp = await page.createCDPSession();
    // A real one, sixty times slower, brings each file in the same part of a day sixty times longer.
    const bytes = 1_500_000;
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 20,
      downloadThroughput: bytes,
      uploadThroughput: bytes,
    });
    const { code, world } = await live.play(0);
    await expect.poll(here).toEqual(BY_DAY);
    expect(asked).toEqual(BY_DAY);
    await expect.poll(() => level('calm')).toBeGreaterThan(HEARD);

    // The night falls before its music is here, which then comes in by itself.
    jump(world, 1);
    await expect.poll(() => world.night).toBe(true);
    await expect.poll(() => asked.slice(4)).toEqual(['combat', 'crickets']);
    await expect.poll(() => level('combat')).toBeGreaterThan(HEARD);
    await expect.poll(() => level('crickets')).toBeGreaterThan(HEARD);

    // The end is asked for before it comes.
    world.hurtBeast(world.beastHp * 0.4);
    await expect.poll(here).toContain('later');
    world.hurtBeast(world.beastHp);
    await page.waitForSelector('#lobby[open]');
    await page.click('#go');
    await page.waitForSelector('#lobby:not([open])');
    const again = live.manager.rooms.get(code)!.host.world;
    jump(again, 0.6);
    const { tick } = again;
    await expect.poll(live.tick).toBeGreaterThan(tick + 15);
    expect(asked).toEqual([...BY_DAY, 'combat', 'crickets', 'later']);
  });

  it('are first those of the night for whoever comes back by night, and those of the day before it dawns', async ({
    expect,
    road,
  }) => {
    const { live, asked, level, jump } = road;
    const { world } = await live.play(0);
    jump(world, 1);
    await expect.poll(() => world.night).toBe(true);
    await expect.poll(live.tick).toBeGreaterThan(0);
    // What the page asked for until it went away does not count.
    live.page.once('framenavigated', () => (asked.length = 0));
    await live.page.reload();
    await loaded(live.page);
    // Without a gesture the browser lets nothing sound.
    await live.page.keyboard.press('KeyW');
    await expect.poll(() => level('combat')).toBeGreaterThan(HEARD);
    await expect.poll(() => level('crickets')).toBeGreaterThan(HEARD);
    expect(asked).toEqual(['start', 'night', 'combat', 'crickets']);
    jump(world, 0.6);
    await expect.poll(() => asked.slice(4)).toEqual(['calm', 'meadow']);
  });

  it('that were given up are asked for again with another game, and the player knows there is a newer version', async ({
    expect,
    road,
  }) => {
    const { live, asked, meet, level, jump } = road;
    const { page } = live;
    meet((file, request) => void (file === 'combat' ? request.respond({ status: 404 }) : request.continue()));
    await live.hurry();
    const { code, world } = await live.play(0);
    const times = (): number => asked.filter((file) => file === 'combat').length;
    jump(world, 0.6);
    await expect.poll(times).toBe(3);
    await expect.poll(() => page.$eval('#banner', (el) => el.textContent)).toContain('Hay una versión nueva del juego');
    meet((_, request) => void request.continue());
    world.hurtBeast(world.beastHp);
    await page.waitForSelector('#lobby[open]');
    expect(times()).toBe(3);
    await page.click('#go');
    await page.waitForSelector('#lobby:not([open])');
    jump(live.manager.rooms.get(code)!.host.world, 1);
    await expect.poll(() => level('combat')).toBeGreaterThan(HEARD);
    expect(times()).toBe(4);
  });

  it('that arrive with the game stopped are not heard until it goes on', async ({ expect, road }) => {
    const { live, meet, here, level } = road;
    const { page } = live;
    let calm: HTTPRequest | undefined;
    meet((file, request) => void (file === 'calm' ? (calm = request) : request.continue()));
    await page.click('#solo');
    await page.waitForSelector('#lobby[open]');
    await page.click('#go');
    await page.waitForSelector('#lobby:not([open])');
    await expect.poll(() => calm).toBeDefined();
    await page.keyboard.press('Escape');
    await page.waitForSelector('#pause[open]');
    void calm!.continue();
    await expect.poll(here).toContain('calm');
    // It plays, and nobody hears it.
    await expect.poll(() => level('calm')).toBeGreaterThan(HEARD * 10);
    expect(await level('music')).toBeLessThan(HEARD);
    await page.keyboard.press('Escape');
    await expect.poll(() => level('music')).toBeGreaterThan(HEARD);
  });
});
