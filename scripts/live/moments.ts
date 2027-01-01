import type { HTTPRequest, Page } from 'puppeteer-core';
import { afterAll, beforeAll, describe, test } from 'vitest';
import { DAY_TICKS, NIGHT_TICKS, type World } from '../../packages/shared/src/index.ts';
import type { OpenBrowser } from '../ver/browser.ts';
import { Live, loaded } from '../ver/live.ts';
import { sharedBrowser, sharedClient } from '../ver/shared.ts';

/** The recorded sounds, each one asked for when the game is about to need it. */

let opened: OpenBrowser, dist: string;
beforeAll(async () => {
  dist = await sharedClient();
  opened = await sharedBrowser();
}, 60_000);
afterAll(() => opened.close());

const SOUND = /\/(\w+)-[^/]*\.(webm|m4a)$/;
const PICTURE = /\/(\w+)-[^/]*(\.webp)$/;
/** What the player reads when the server no longer has something. */
const NEWER = 'Hay una versión nueva del juego';
/** What the farm asks for by day, in order. */
const BY_DAY = ['start', 'harvest', 'night', 'calm', 'meadow'];

interface Road {
  live: Live;
  /** The sounds that the page has asked for, in order. */
  asked: string[];
  /** How many times it has asked for one. */
  times: (file: string) => number;
  /** What happens with the next ones, and with the drawings, as `day.webp`. Without it, they go on as usual. */
  meet: (what: (file: string, request: HTTPRequest) => void) => void;
  /** Those that are here, without what the game makes, which with the tools includes what comes with every part. */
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
        const sound = SOUND.exec(request.url())?.[1];
        const picture = PICTURE.exec(request.url());
        if (sound) asked.push(sound);
        if (sound || picture) handle(sound ?? `${picture![1]}${picture![2]}`, request);
        else void request.continue();
      });
    });
    const { page } = live;
    await use({
      live,
      asked,
      times: (file) => asked.filter((one) => one === file).length,
      meet: (what) => (handle = what),
      here: () =>
        page.evaluate(() => {
          const { buffers, reels } = window.__ce!.sound.library;
          return [...buffers.keys(), ...reels.keys()].filter(
            (file) => !['synth', 'stand-in', 'game', 'turnip'].includes(file),
          );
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
/** Every sound that is needed has arrived or was given up. */
const settled = async (page: Page): Promise<void> => {
  await page.waitForFunction(() => !window.__ce!.sound.library.later['running']);
};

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
    // With the menu, only what is heard there and in the first seconds of a game.
    await expect.poll(here).toEqual(['start']);
    expect(asked).toEqual(['start']);
    const { code, world } = await live.play(0);
    await expect.poll(here).toEqual(BY_DAY);
    expect(asked).toEqual(BY_DAY);
    await expect.poll(() => level('calm')).toBeGreaterThan(HEARD);

    // The night falls before its music is here, which then comes in by itself.
    jump(world, 1);
    await expect.poll(() => world.night).toBe(true);
    await expect.poll(() => asked.slice(5)).toEqual(['combat', 'crickets']);
    await expect.poll(() => level('combat')).toBeGreaterThan(HEARD);
    await expect.poll(() => level('crickets')).toBeGreaterThan(HEARD);

    // The end is asked for before it comes.
    world.hurtBeast(world.beastHp * 0.4);
    await expect.poll(here).toContain('later');
    world.hurtBeast(world.beastHp);
    await page.waitForSelector('#lobby.ready');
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
    // On a slow machine the night has time to hurt the beast, and the sounds of the end would be asked for too.
    world.hurtBeast = () => {};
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
    expect(asked).toEqual(['start', 'harvest', 'night', 'combat', 'crickets']);
    jump(world, 0.6);
    await expect.poll(() => asked.slice(5)).toEqual(['calm', 'meadow']);
  });

  it('that were given up are asked for again with the network or another game', async ({ expect, road }) => {
    const { live, times, meet, level, jump } = road;
    const { page } = live;
    meet((file, request) => void (file === 'combat' ? request.abort() : request.continue()));
    await live.hurry();
    const { code, world } = await live.play(0);
    jump(world, 0.6);
    await expect.poll(() => times('combat')).toBe(3);
    await settled(page);
    await page.evaluate(() => dispatchEvent(new Event('online')));
    await expect.poll(() => times('combat')).toBe(6);
    await settled(page);
    meet((_, request) => void request.continue());
    world.hurtBeast(world.beastHp);
    await page.waitForSelector('#lobby.ready');
    expect(times('combat')).toBe(6);
    await page.click('#go');
    await page.waitForSelector('#lobby:not([open])');
    jump(live.manager.rooms.get(code)!.host.world, 1);
    await expect.poll(() => level('combat')).toBeGreaterThan(HEARD);
    expect(times('combat')).toBe(7);
  });

  it('that were given up are asked for again when the room comes back', async ({ expect, road }) => {
    const { live, times, meet, level, jump } = road;
    const { page } = live;
    meet((file, request) => void (file === 'combat' ? request.abort() : request.continue()));
    await live.hurry();
    const { world } = await live.play(0);
    jump(world, 0.6);
    await expect.poll(() => times('combat')).toBe(3);
    await settled(page);
    meet((_, request) => void request.continue());
    live.cut();
    await expect.poll(live.notice).toBe('Reconectando…');
    // The same part of the day: only the connection is new.
    jump(world, 0.6);
    live.reconnect();
    await expect.poll(() => times('combat')).toBe(4);
    expect(world.night).toBe(false);
    jump(world, 1);
    await expect.poll(() => level('combat')).toBeGreaterThan(HEARD);
  });

  it('that were lost with the network, playing alone, are there by night all the same', async ({ expect, road }) => {
    const { live, times, here, level } = road;
    const { page } = live;
    const part = (to: number): Promise<void> =>
      page.evaluate((clock) => {
        const { world } = (window.__ce!.game as unknown as { link: { host: { world: World } } }).link.host;
        world.clock = Math.round(clock);
        world.food = 100;
      }, to * DAY_TICKS);
    await live.hurry();
    await page.click('#solo');
    await page.waitForSelector('#lobby[open]');
    await page.click('#go');
    await page.waitForSelector('#lobby:not([open])');
    await expect.poll(here).toEqual(BY_DAY);
    live.cut();
    await part(0.6);
    // Refused by the other end: the page is never told that there is a network again.
    await expect.poll(() => [times('combat'), times('crickets')]).toEqual([3, 3]);
    await settled(page);
    live.reconnect();
    await part(1);
    await expect.poll(() => level('combat')).toBeGreaterThan(HEARD);
    await expect.poll(() => level('crickets')).toBeGreaterThan(HEARD);
  });

  it('and the drawings that the server no longer has are said once between them all', async ({ expect, road }) => {
    const { live, times, meet, jump } = road;
    const { page } = live;
    const gone = ['combat', 'day.webp'];
    meet((file, request) => void (gone.includes(file) ? request.respond({ status: 404 }) : request.continue()));
    const banners = await page.evaluateHandle(() => {
      const said: string[] = [];
      const el = document.querySelector('#banner')!;
      new MutationObserver(() => said.push(el.textContent)).observe(el, { childList: true });
      return said;
    });
    const said = async (): Promise<number> => (await banners.jsonValue()).filter((text) => text.includes(NEWER)).length;
    await live.hurry();
    const { world } = await live.play(0);
    await expect.poll(said).toBe(1);
    jump(world, 0.6);
    await expect.poll(() => times('combat')).toBe(3);
    await settled(page);
    expect(await said()).toBe(1);
  });

  it('that the server no longer has are also said', async ({ expect, road }) => {
    const { live, meet, jump } = road;
    const { page } = live;
    meet((file, request) => void (file === 'combat' ? request.respond({ status: 404 }) : request.continue()));
    await live.hurry();
    const { world } = await live.play(0);
    jump(world, 0.6);
    await expect.poll(() => page.$eval('#banner', (el) => el.textContent)).toContain(NEWER);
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
    // What was being heard takes a moment to go out, and a file can be ready before that.
    const gate = (): Promise<number> => page.evaluate(() => window.__ce!.sound.player['mixer']!['gates'][0].gain.value);
    await expect.poll(gate).toBeLessThan(HEARD);
    void calm!.continue();
    await expect.poll(here).toContain('calm');
    // It plays, and nobody hears it.
    await expect.poll(() => level('calm')).toBeGreaterThan(HEARD * 10);
    expect(await level('music')).toBeLessThan(HEARD);
    await page.keyboard.press('Escape');
    await expect.poll(() => level('music')).toBeGreaterThan(HEARD);
  });
});
