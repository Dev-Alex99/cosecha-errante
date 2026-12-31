import { readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { afterAll, beforeAll, describe, test } from 'vitest';
import { BEAST, Biome, Crop, DAY_TICKS, EnemyKind, Leg, Stage } from '../../packages/shared/src/index.ts';
import type { Later } from '../../packages/client/src/download.ts';
import type { Lands } from '../../packages/client/src/render/lands.ts';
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
const FILE = /^\/assets\/((\w+)-[^/]*\.js)$/;
const NEWER = 'Hay una versión nueva del juego';

/** A file that the page asks for. */
interface Order {
  part: string;
  file: string;
  give: () => void;
  refuse: (status: 404 | 503) => void;
}

interface Road {
  live: Live;
  /** The files of the parts that the server has been asked for, in order. What the browser keeps does not count. */
  asked: string[];
  /** The parts whose code is working. */
  here: () => Promise<string[]>;
  errors: unknown[];
  /**
   * Opens the menu. `meet` says what happens with each file that is asked for, by anybody. `impatient`: the page gives up
   * soon on what does not answer.
   */
  open: (meet: (order: Order) => void, impatient?: boolean) => Promise<void>;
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
        // Not in the browser: whoever gets in between there leaves it without what it keeps, and each file comes twice.
        live.meet((path, answer, give) => {
          const [, file, part] = FILE.exec(path) ?? [];
          if (!file || !PARTS.includes(part)) return give();
          asked.push(file);
          meet({ part, file, give, refuse: (status) => void answer.writeHead(status).end() });
        });
        await live.open(async (page) => {
          page.on('pageerror', (error) => errors.push(error));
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
          const [, alone, rest] = parts as Later<string>[];
          const all = {
            // Whoever makes its sounds must have come too.
            boss: sound?.library.sounds.queenClimb,
            choices: game.cast?.['works'],
            ember: sound?.library.sounds.emberClimb,
            lands: game.countries,
            letters: !rest['missing'].has('letters'),
            map: !rest['missing'].has('map'),
            outlines: !rest['missing'].has('outlines'),
            pass: game.beast.pass,
            play: game.cast,
            solo: alone.isDone,
            sound: sound as object | null,
            village: game.beast.village,
            waking: game.cast?.['farm'].waking,
          };
          return Object.entries(all).flatMap(([name, one]) => (one ? [name] : []));
        }),
      settled: () =>
        live.page.waitForFunction(() => (window.__ce!.parts as Later<string>[]).every((later) => !later['running'])),
    });
  },
});

const give = ({ give: pass }: Order): void => pass();
const partOf = (file: string): string => file.split('-')[0];
/** Those that were asked for more than once, one time less. */
const twice = (files: readonly string[]): string[] => files.filter((file, i) => files.indexOf(file) !== i);
const without = (name: string): string[] => PARTS.filter((one) => one !== name);

describe.concurrent('the parts of the code', { timeout: 60_000 }, () => {
  it('arrive with the menu, each one once, and in a game nothing more is asked for', async ({ expect, road }) => {
    const { live, asked, here, errors, open, settled } = road;
    await open(give);
    await expect.poll(here).toEqual(PARTS);
    await settled();
    await live.play(0);
    await expect.poll(live.tick).toBeGreaterThan(30);
    expect([...new Set(asked.map(partOf))].toSorted()).toEqual(PARTS);
    expect(twice(asked)).toEqual([]);
    expect(errors).toEqual([]);
  });

  it('that never come hold nobody: neither the menu, nor the game, nor the other parts', async ({ expect, road }) => {
    const { live, asked, here, errors, open } = road;
    // Neither yes nor no.
    await open(({ part, give: pass }) => {
      if (part !== 'lands') pass();
    }, true);
    const { world } = await live.play(0);
    const { tick } = world;
    await expect.poll(live.tick).toBeGreaterThan(tick + 30);
    await expect.poll(here).toEqual(without('lands'));
    expect(asked.map(partOf)).toContain('lands');
    expect(errors).toEqual([]);
  });

  it('are nowhere at all, and the game goes on without them', async ({ expect, road }) => {
    const { live, here, errors, open, settled } = road;
    await open(({ part, give: pass, refuse }) => (part === FIRST ? pass() : refuse(503)));
    const { world } = await live.play(0);
    await live.page.keyboard.press('KeyM');
    await settled();
    // The banner says what the large letters would.
    world.clock = DAY_TICKS - 5;
    await expect.poll(() => live.page.$eval('#banner', (el) => el.textContent)).toMatch(/^Noche 1\./);
    // Each thing that a part shows: night falls, a plant is about to wake up and the beast is at the pass.
    Object.assign(world, { night: false, clock: DAY_TICKS - 5, distance: BEAST.journey, leg: Leg.Pass });
    world.plots[0] = { stage: Stage.Restless, crop: Crop.Corn, t: 0, patience: 1, compost: false };
    const { tick } = world;
    await expect.poll(live.tick).toBeGreaterThan(tick + 60);
    // Something waits to be chosen, and whoever ends that night comes: they are fought without their cards.
    Object.assign(world, { sap: 40, leg: Leg.LastNight, night: true });
    const [queen, ember] = [EnemyKind.NestQueen, EnemyKind.EmberColossus].map((kind) =>
      world.spawnEnemy(kind, 60, 0, true)!,
    );
    await live.page.keyboard.press('KeyE');
    for (const state of ['raise', 'slam', 'walk']) {
      for (const one of [queen, ember]) Object.assign(one, { state, age: 0 });
      const now = world.tick;
      await expect.poll(live.tick).toBeGreaterThan(now + 10);
    }
    await expect.poll(() => live.page.$eval('#clock', (el) => el.textContent)).toContain('caiga el jefe');
    world.hurtEnemy(queen, 1e4, 1, 0, 0, 0);
    const fallen = world.tick;
    await expect.poll(live.tick).toBeGreaterThan(fallen + 10);
    expect(await here()).toEqual([FIRST]);
    expect(errors).toEqual([]);
  });

  it('that fail are asked for again after the rest, and get into the game that is being played', async ({
    expect,
    road,
  }) => {
    const { live, asked, here, errors, open } = road;
    const failed: string[] = [];
    await open(({ part, file, give: pass, refuse }) => {
      if (part !== 'waking' || failed.length > 0) return pass();
      failed.push(file);
      refuse(503);
    });
    await live.play(0);
    await expect.poll(here).toEqual(PARTS);
    expect(twice(asked)).toEqual(failed);
    expect(asked.at(-1)).toBe(failed[0]);
    expect(errors).toEqual([]);
  });

  it('lose a file that several of them need while the menu opens, and only that one is asked for again', async ({
    expect,
    road,
  }) => {
    const { asked, here, errors, open, settled } = road;
    // Its own only names the one that has it all, which the rest use too.
    const folder = resolve(dist, 'assets'),
      [largest] = readdirSync(folder)
        .filter((file) => file.endsWith('.js') && partOf(file) === FIRST)
        .toSorted((a, b) => statSync(resolve(folder, b)).size - statSync(resolve(folder, a)).size);
    await open(({ file, give: pass, refuse }) => {
      if (file === largest && !twice(asked).includes(file)) refuse(503);
      else pass();
    });
    await expect.poll(here).toEqual(PARTS);
    await settled();
    expect(twice(asked)).toEqual([largest]);
    expect(errors).toEqual([]);
  });

  it('that bring the biomes while the screen is lost show them when it comes back', async ({ expect, road }) => {
    const { live, here, errors, open } = road;
    let lands: Order | undefined;
    await open((order) => {
      if (order.part === 'lands' && !lands) lands = order;
      else order.give();
    });
    await live.play(0);
    await expect.poll(() => lands).toBeDefined();
    const lost = await live.page.evaluateHandle(() => {
      const { gl } = window.__ce!.view.app.renderer as unknown as { gl: WebGL2RenderingContext };
      const loses = gl.getExtension('WEBGL_lose_context')!;
      loses.loseContext();
      return loses;
    });
    const { file } = lands!;
    lands!.give();
    await live.page.waitForFunction(
      (name) => performance.getEntriesByType('resource').some((one) => one.name.endsWith(name)),
      {},
      file,
    );
    // It has time to be used, and to come out wrong.
    await sleep(500);
    await lost.evaluate((loses) => loses.restoreContext());
    await expect.poll(here).toEqual(PARTS);
    const place = () =>
      live.page.evaluate(() => {
        const lands = (window.__ce!.view as unknown as View).scenery.lands as Lands | null;
        return lands?.['terrain']?.['kinds'][0] ?? null;
      });
    await expect.poll(place).toBe(Biome.Forest);
    expect(errors).toEqual([]);
  });

  it('that bring the sound after the first gesture are heard without another one', async ({ expect, road }) => {
    const { live, errors, open } = road;
    let sound: Order | undefined;
    await open((order) => {
      if (order.part === 'sound' && !sound) sound = order;
      else order.give();
    });
    await expect.poll(() => sound).toBeDefined();
    await live.page.click('#create');
    await live.page.waitForSelector('#lobby[open]');
    sound!.give();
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
    await open(({ part, give: pass, refuse }) => (part === 'pass' ? refuse(404) : pass()));
    const { page } = live;
    await expect.poll(() => page.$eval('#status', (el) => el.textContent)).toContain(NEWER);
    expect(asked.map(partOf).filter((part) => part === 'pass')).toHaveLength(3);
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
    await open(({ give: pass, refuse }) => (newer ? refuse(404) : pass()));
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
