import type { HTTPRequest } from 'puppeteer-core';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, test } from 'vitest';
import { BEAST, Crop, DAY_TICKS, Leg, Stage } from '../../packages/shared/src/index.ts';
import type { Later } from '../../packages/client/src/download.ts';
import type { View } from '../../packages/client/src/render/view.ts';
import type { OpenBrowser } from '../ver/browser.ts';
import { Live, hurryParts } from '../ver/live.ts';
import { sharedBrowser, sharedClient } from '../ver/shared.ts';

/** The code that arrives once the menu is seen, over a network that does not bring it as it should. */

let opened: OpenBrowser, dist: string;
beforeAll(async () => {
  dist = await sharedClient();
  opened = await sharedBrowser();
}, 60_000);
afterAll(() => opened.close());

const PARTS = readdirSync(resolve(import.meta.dirname, '../../packages/client/src/parts'))
  .map((file) => file.replace(/\.ts$/, ''))
  .toSorted();
/** Nothing else arrives until this one has: what the others give is for whoever plays. */
const FIRST = 'play';
const FILE = /\/assets\/(\w+)-[^/]*\.js(\?\d+)?$/;
const NEWER = 'Hay una versión nueva del juego';

interface Road {
  live: Live;
  /** The parts that have been asked for through the network, in order. */
  asked: string[];
  /** The parts whose code is working. */
  here: () => Promise<string[]>;
  errors: unknown[];
  /** Opens the menu. `meet` says what happens with each time that a part is asked for, by anybody.
   * `impatient`: the page gives up soon on what does not answer. */
  open: (meet: (name: string, request: HTTPRequest) => void, impatient?: boolean) => Promise<void>;
  /** All of them have arrived or were given up. */
  settled: () => Promise<unknown>;
}

const it = test.extend<{ road: Road }>({
  road: async ({ onTestFinished }, use) => {
    const live = new Live(opened.browser, dist);
    onTestFinished(() => live.close());
    const asked: string[] = [],
      errors: unknown[] = [];
    await use({
      live,
      asked,
      errors,
      async open(meet, impatient = false) {
        await live.open(async (page) => {
          /** What the browser already has: it gives it again without the network. */
          const had = new Set<string>();
          page.on('response', (response) => response.ok() && had.add(response.url()));
          page.on('pageerror', (error) => errors.push(error));
          await page.setRequestInterception(true);
          page.on('request', (request) => {
            const name = FILE.exec(request.url())?.[1];
            if (!name || !PARTS.includes(name) || had.has(request.url())) {
              void request.continue();
              return;
            }
            // Of the first one there are two files, and they are asked for together.
            if (name !== FIRST || asked.at(-1) !== FIRST) asked.push(name);
            meet(name, request);
          });
          // Only for what never arrives. On a slow machine, what does arrive takes longer than this.
          if (impatient)
            await page.evaluateOnNewDocument(() => {
              const give = AbortSignal.timeout.bind(AbortSignal);
              AbortSignal.timeout = (ms) => give(ms / 20);
            });
        }, true);
        // The rest of the parts are not asked for until the first one is here.
        await live.page.waitForFunction(() => window.__ce!.parts!.length > 2);
        await hurryParts(live.page);
      },
      here: () =>
        live.page.evaluate(() => {
          const { view, sound, parts } = window.__ce!;
          const game = view as unknown as View;
          const all = {
            // Whoever makes its sounds must have come too.
            boss: sound?.library.sounds.queenClimb,
            lands: game.countries,
            letters: document.querySelector('#cards .bloom'),
            pass: game.beast.pass,
            play: game.cast,
            solo: (parts as Later<string>[])[1].isDone,
            sound: sound as object | null,
            waking: game.cast?.['farm'].waking,
          };
          return Object.entries(all).flatMap(([name, one]) => (one ? [name] : []));
        }),
      settled: () =>
        live.page.waitForFunction(() => (window.__ce!.parts as Later<string>[]).every((later) => !later['running'])),
    });
  },
});

const without = (name: string): string[] => PARTS.filter((one) => one !== name);

describe.concurrent('the parts of the code', { timeout: 60_000 }, () => {
  it('arrive with the menu, each one once, and in a game nothing more is asked for', async ({ expect, road }) => {
    const { live, asked, here, errors, open, settled } = road;
    await open((_, request) => void request.continue());
    await expect.poll(here).toEqual(PARTS);
    await settled();
    await live.play(0);
    await expect.poll(live.tick).toBeGreaterThan(30);
    expect(asked.toSorted()).toEqual(PARTS);
    expect(errors).toEqual([]);
  });

  it('that never come hold nobody: neither the menu, nor the game, nor the other parts', async ({ expect, road }) => {
    const { live, asked, here, errors, open } = road;
    // Neither yes nor no.
    await open((name, request) => void (name === 'lands' || request.continue()), true);
    const { world } = await live.play(0);
    const { tick } = world;
    await expect.poll(live.tick).toBeGreaterThan(tick + 30);
    await expect.poll(here).toEqual(without('lands'));
    expect(asked.filter((name) => name === 'lands').length).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });

  it('are nowhere at all, and the game goes on without them', async ({ expect, road }) => {
    const { live, here, errors, open, settled } = road;
    await open((name, request) => void (name === FIRST ? request.continue() : request.respond({ status: 503 })));
    const { world } = await live.play(0);
    await live.page.keyboard.press('KeyM');
    await settled();
    // Each thing that a part shows: night falls, a plant is about to wake up and the beast is at the pass.
    Object.assign(world, { clock: DAY_TICKS - 5, distance: BEAST.journey, leg: Leg.Pass });
    world.plots[0] = { stage: Stage.Restless, crop: Crop.Corn, t: 0, patience: 1, compost: false };
    const { tick } = world;
    await expect.poll(live.tick).toBeGreaterThan(tick + 60);
    // The banner says what the large letters would.
    await expect.poll(() => live.page.$eval('#banner', (el) => el.textContent)).toMatch(/amanece/i);
    expect(await here()).toEqual([FIRST]);
    expect(errors).toEqual([]);
  });

  it('that fail are asked for again after the rest, and get into the game that is being played', async ({
    expect,
    road,
  }) => {
    const { live, asked, here, errors, open } = road;
    const failed: string[] = [];
    await open((name, request) => {
      if (name !== 'waking' || failed.length > 0) return void request.continue();
      failed.push(name);
      void request.respond({ status: 503 });
    });
    await live.play(0);
    await expect.poll(here).toEqual(PARTS);
    expect(asked.toSorted()).toEqual([...PARTS, 'waking'].toSorted());
    expect(asked.at(-1)).toBe('waking');
    expect(errors).toEqual([]);
  });

  it('that bring the sound after the first gesture are heard without another one', async ({ expect, road }) => {
    const { live, errors, open } = road;
    let sound: HTTPRequest | undefined;
    await open((name, request) => {
      if (name === 'sound' && !sound) sound = request;
      else void request.continue();
    });
    await expect.poll(() => sound).toBeDefined();
    await live.page.click('#create');
    await live.page.waitForSelector('#lobby[open]');
    void sound!.continue();
    const state = () =>
      live.page.evaluate(() => {
        const hook = window.__ce!.sound as (typeof window.__ce & object)['sound'] | null;
        return hook?.player['ctx']?.state;
      });
    await expect.poll(state).toBe('running');
    expect(errors).toEqual([]);
  });

  it('that are not in the server any more are said in the menu, and once in the game, which goes on', async ({
    expect,
    road,
  }) => {
    const { live, asked, here, errors, open, settled } = road;
    await open((name, request) => void (name === 'pass' ? request.respond({ status: 404 }) : request.continue()));
    const { page } = live;
    await expect.poll(() => page.$eval('#status', (el) => el.textContent)).toContain(NEWER);
    expect(asked.filter((name) => name === 'pass')).toHaveLength(3);
    const { world } = await live.play(0);
    await expect.poll(() => page.$eval('#banner', (el) => el.textContent)).toContain(NEWER);
    await settled();
    const { tick } = world;
    await expect.poll(live.tick).toBeGreaterThan(tick);
    expect(await here()).toEqual(without('pass'));
    expect(errors).toEqual([]);
  });

  it('that have arrived are not asked for again when a newer version takes them away', async ({ expect, road }) => {
    const { live, here, errors, open } = road;
    let newer = false;
    await open((_, request) => void (newer ? request.respond({ status: 404 }) : request.continue()));
    await expect.poll(here).toEqual(PARTS);
    newer = true;
    const { world } = await live.play(0);
    const { tick } = world;
    await expect.poll(live.tick).toBeGreaterThan(tick + 30);
    await live.page.evaluate(() => dispatchEvent(new Event('online')));
    expect(await live.page.$eval('#banner', (el) => el.textContent)).not.toContain(NEWER);
    expect(await here()).toEqual(PARTS);
    expect(errors).toEqual([]);
  });
});
