import { readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { afterAll, beforeAll, describe, test } from 'vitest';
import {
  BEAST,
  Biome,
  Crop,
  DAY_TICKS,
  EnemyKind,
  Leg,
  NIGHT_TICKS,
  Stage,
  type BiomeId,
  type GameHost,
  type World,
} from '../../packages/shared/src/index.ts';
import { CLOSE, OF_THE_ROAD, WITH_MENU } from '../../packages/client/src/coming.ts';
import type { Later } from '../../packages/client/src/download.ts';
import type { Lands } from '../../packages/client/src/render/lands.ts';
import type { View } from '../../packages/client/src/render/view.ts';
import type { OpenBrowser } from '../ver/browser.ts';
import { Live, hurryParts, raiseBoth } from '../ver/live.ts';
import { sharedBrowser, sharedClient } from '../ver/shared.ts';

/** The code that arrives once the menu is seen, each part before its moment, over a network that does not bring it as it should. */

let opened: OpenBrowser, dist: string;
beforeAll(async () => {
  dist = await sharedClient();
  opened = await sharedBrowser();
}, 60_000);
afterAll(() => opened.close());

const PARTS = readdirSync(resolve(import.meta.dirname, '../../packages/client/src/parts'))
  .map((file) => file.replace(/\.ts$/, ''))
  .filter((name) => name !== 'entrance' && name !== 'gamepad' && name !== 'touch') // They have their own tests.
  .toSorted();
/** Nothing else arrives until this one has: what the others give is for whoever plays. */
const FIRST = 'play';
/** Those that come with the menu, and those that are there when a game starts. */
const MENU = [FIRST, 'solo', ...WITH_MENU].toSorted(),
  ROAD = [FIRST, 'solo', ...OF_THE_ROAD.code].toSorted();
/** Those of a journey with the usual crops, and with nothing standing at the village. */
const USUAL = PARTS.filter((name) => !['onion', 'seeds', 'gear', 'crafts', 'honours', 'who'].includes(name)),
  /** Through the forest and the volcano: nobody asks there for whoever waits in the ice. */
  WARM = USUAL.filter((name) => name !== 'hunger'),
  /** Only through the volcano, before the last stretch: there the Queen does not come. */
  VOLCANO = WARM.filter((name) => name !== 'queen' && name !== 'fury');
const FILE = /^\/assets\/((\w+)-[^/]*\.js)$/;
const NEWER = 'Hay una versión nueva del juego';

/** A file that the page asks for. */
interface Order {
  part: string;
  file: string;
  give: () => void;
  refuse: (status: 404 | 503) => void;
}

/** The beast walks through that biome, and is that part of the way to its pass. */
const walks = (world: World, part: number, biome: BiomeId = Biome.Volcano): object =>
  Object.assign(world, { route: biome, biome, distance: BEAST.journey * part });

interface Road {
  live: Live;
  /** The files of the parts that the server has been asked for, in order. What the browser keeps does not count. */
  asked: string[];
  /** From then on, the server has nothing of this version. Returns what it is asked for. */
  vanish: () => string[];
  /** The parts whose code is working. */
  here: () => Promise<string[]>;
  errors: unknown[];
  /** Opens the menu. `meet`: what is done with each file asked for. `impatient`: what does not answer is soon given up. */
  open: (meet: (order: Order) => void, impatient?: boolean) => Promise<void>;
  /** All of them have arrived or were given up. */
  settled: () => Promise<unknown>;
}

const it = test.extend<{ road: Road }>({
  road: async ({ onTestFinished }, use) => {
    const live = new Live(opened.browser, dist);
    live.isBeginner = true;
    onTestFinished(() => live.close());
    const asked: string[] = [],
      errors: unknown[] = [];
    let lost: string[] | null = null;
    await use({
      live,
      asked,
      errors,
      vanish: () => (lost = []),
      async open(meet, impatient = false) {
        // Not in the browser: whoever gets in between there leaves it without what it keeps, and each file comes twice.
        live.meet((path, answer, give) => {
          if (lost && path.startsWith('/assets/')) {
            lost.push(path);
            return void answer.writeHead(404).end();
          }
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
          // What shows that each one works, and those of which it is enough that they have come.
          const all = {
            // Whoever makes its sounds must have come too.
            boss: sound?.library.sounds.queenClimb,
            choices: game.cast?.['works'],
            crafts: game['crafts'],
            ember: sound?.library.sounds.emberClimb,
            epilogue: game.epilogue,
            fury: sound?.library.sounds.queenShed,
            gear: game.cast?.['players'].gear,
            guests: game.cast?.['songs'],
            guide: document.querySelector('#lesson'),
            honours: game.cast?.['honours'],
            hunger: sound?.library.sounds.hungerClimb,
            lands: game.countries,
            pass: game.beast.pass,
            play: game.cast,
            solo: alone.isDone,
            sound: sound as object | null,
            twilight: game['twilight'],
            vigil: game.cast?.['farm'].vigil,
            village: game.beast.village,
            waking: game.cast?.['farm'].waking,
            yard: game['yard'],
          };
          const plain = 'bane cards end eye letters map outlines pages queen room seeds who'.split(' ');
          return [
            ...Object.entries(all).flatMap(([name, one]) => (one ? [name] : [])),
            ...plain.filter((name) => !rest['missing'].has(name)),
          ].toSorted();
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
const without = (name: string): string[] => ROAD.filter((one) => one !== name);

describe.concurrent('the parts of the code', { timeout: 60_000 }, () => {
  it('arrive each one before its moment, and only once', async ({ expect, road }) => {
    const { live, asked, here, errors, open, settled } = road;
    const parts = () => [...new Set(asked.map(partOf))].toSorted();
    await open(give);
    await expect.poll(here).toEqual(MENU);
    await settled();
    expect(parts()).toEqual(MENU);
    const { world } = await live.play(0);
    await expect.poll(here).toEqual(ROAD);
    await expect.poll(live.tick).toBeGreaterThan(world.tick + 30);
    // In the forest, and with the volcano next, nothing of whoever waits in it.
    Object.assign(world, { distance: BEAST.journey * (CLOSE - 0.02) });
    await expect.poll(live.tick).toBeGreaterThan(world.tick + 10);
    expect(parts()).toEqual(ROAD);
    world.distance = BEAST.journey * CLOSE;
    const near = [...ROAD, 'bane', 'boss', 'epilogue', 'fury', 'pass', 'queen'];
    await expect.poll(here).toEqual(near.toSorted());
    Object.assign(world, { distance: BEAST.journey, leg: Leg.Pass });
    await expect.poll(here).toEqual([...near, 'guests', 'vigil', 'eye', 'village'].toSorted());
    expect(asked.map(partOf)).not.toContain('ember');
    Object.assign(walks(world, CLOSE), { leg: Leg.Road });
    await expect.poll(here).toEqual(WARM);
    walks(world, CLOSE, Biome.Ice);
    await expect.poll(here).toEqual(USUAL);
    raiseBoth(world);
    await expect.poll(here).toEqual(PARTS.filter((name) => name !== 'onion' && name !== 'seeds'));
    expect({ twice: twice(asked), errors }).toEqual({ twice: [], errors: [] });
  });

  it('are first those of the fight for whoever reloads in the middle of it, and nobody waits', async ({
    expect,
    road,
  }) => {
    const { live, asked, here, errors, open } = road;
    let ember: Order | undefined;
    await open((order) => {
      if (order.part === 'ember') ember = order;
      else order.give();
    });
    const { world } = await live.play(0);
    await expect.poll(here).toEqual(ROAD);
    walks(world, 1);
    Object.assign(world, { leg: Leg.LastNight, night: true });
    const boss = world.spawnEnemy(EnemyKind.EmberColossus, 60, 0, true)!;
    await expect.poll(() => ember).toBeDefined();
    ember = undefined;
    asked.length = 0;
    const seen = (): Promise<string | undefined> =>
      live.page.evaluate(() => {
        const enemies = window.__ce?.game?.latest?.enemies as unknown as Map<number, { state: string }> | undefined;
        return enemies && [...enemies.values()][0]?.state;
      });
    // Going into a room takes away what `open` wrote in the address.
    await live.page.evaluate(() => (location.hash = 'partes'));
    await live.page.reload();
    await expect.poll(seen, { timeout: 20_000 }).toBeDefined();
    // It fights with its silhouette, or as if it walked, and the game goes on.
    Object.assign(boss, { state: 'slam', age: 0 });
    const { tick } = world;
    await expect.poll(live.tick).toBeGreaterThan(tick + 20);
    await expect.poll(() => ember).toBeDefined();
    expect(await here()).not.toContain('ember');
    ember!.give();
    await expect.poll(here).toContain('ember');
    await expect.poll(here).toEqual(VOLCANO);
    expect(errors).toEqual([]);
  });

  it('of a boss that fail until its night are there for it all the same', async ({ expect, road }) => {
    const { live, asked, here, errors, open, settled } = road;
    let fails = true;
    await open(({ part, give: pass, refuse }) => (fails && ['boss', 'ember'].includes(part) ? refuse(503) : pass()));
    const { world } = await live.play(0);
    await expect.poll(here).toEqual(ROAD);
    walks(world, CLOSE);
    const times = (): number => asked.filter((file) => partOf(file) === 'ember').length;
    await expect.poll(times).toBe(3);
    await settled();
    // Given up. The night falls at the pass, and whoever comes then is fought without it.
    Object.assign(world, { distance: BEAST.journey, leg: Leg.Pass, clock: DAY_TICKS - 5 });
    await expect.poll(() => world.leg).toBe(Leg.LastNight);
    await expect.poll(times).toBeGreaterThan(3);
    expect(world.enemies.some(({ kind }) => kind === EnemyKind.EmberColossus)).toBe(true);
    const { tick } = world;
    await expect.poll(live.tick).toBeGreaterThan(tick + 20);
    expect(await here()).not.toContain('ember');
    await settled();
    fails = false;
    // At midnight, as at dusk, whatever was given up is asked for again.
    world.clock = NIGHT_TICKS / 2 - 5;
    await expect.poll(here).toEqual(VOLCANO);
    expect(errors).toEqual([]);
  });

  it('of the rest of the journey are kept by whoever plays alone, and a newer version takes nothing away', async ({
    expect,
    road,
  }) => {
    const { live, here, errors, open, vanish } = road;
    await open(give);
    const { page } = live;
    await page.waitForFunction(() => (window.__ce!.parts as Later<string>[])[1].isDone);
    await page.click('#solo');
    await page.waitForSelector('#lobby[open]');
    await page.click('#go');
    // All the drawings, also those of the other biomes. The browser has them, and nobody has run or drawn anything.
    await page.waitForFunction(
      () =>
        performance.getEntriesByType('resource').some(({ name }) => /\/ice-[^/]*\.webp$/.test(name)) &&
        performance.getEntriesByType('resource').some(({ name }) => /\/village-[^/]*\.webp$/.test(name)),
      { timeout: 30_000 },
    );
    await page.waitForNetworkIdle({ idleTime: 300 });
    expect(await here()).toEqual(ROAD);
    const lost = vanish();
    await page.evaluate(
      (volcano, leg) => {
        const { host } = (window.__ce!.game as unknown as { link: { host: GameHost } }).link;
        Object.assign(host.world, { route: volcano, biome: volcano, leg });
      },
      Biome.Volcano,
      Leg.Pass,
    );
    await expect.poll(here).toEqual(VOLCANO);
    const drawn = () =>
      page.evaluate(() =>
        ['ember-colossus.walk', 'molten.flow', 'village.hill'].map(
          (clip) => window.__ce!.view.assets.clip(clip).timeline.ends.length > 1,
        ),
      );
    await expect.poll(drawn).toEqual([true, true, false]);
    // The sounds are not kept: until they arrive, the game makes them.
    expect(lost.filter((path) => !/\.(webm|m4a)$/.test(path))).toEqual([]);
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
    Object.assign(world.plots[0], { stage: Stage.Restless, crop: Crop.Corn, t: 0 });
    const { tick } = world;
    await expect.poll(live.tick).toBeGreaterThan(tick + 60);
    // Something waits to be chosen, and whoever ends that night comes: they are fought without their cards.
    Object.assign(world, { sap: 40, leg: Leg.LastNight, night: true });
    const [queen, ember, hunger] = [EnemyKind.NestQueen, EnemyKind.EmberColossus, EnemyKind.WhiteHunger].map((kind) =>
      world.spawnEnemy(kind, 60, 0, true)!,
    );
    await live.page.keyboard.press('KeyE');
    for (const [state, hers] of [
      ['raise', 'rear'],
      ['slam', 'stomp'],
      ['walk', 'walk'],
    ]) {
      for (const one of [queen, ember]) Object.assign(one, { state, age: 0 });
      Object.assign(hunger, { state: hers, age: 0 });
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
      if (part !== 'choices' || failed.length > 0) return pass();
      failed.push(file);
      refuse(503);
    });
    await live.play(0);
    await expect.poll(here).toEqual(ROAD);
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
    await expect.poll(here).toEqual(MENU);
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
    await expect.poll(here).toEqual(ROAD);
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
    await open(({ part, give: pass, refuse }) => (part === 'lands' ? refuse(404) : pass()));
    const { page } = live;
    await expect.poll(() => page.$eval('#status', (el) => el.textContent)).toContain(NEWER);
    expect(asked.map(partOf).filter((part) => part === 'lands')).toHaveLength(3);
    const { world } = await live.play(0);
    await expect.poll(() => page.$eval('#banner', (el) => el.textContent)).toContain(NEWER);
    await settled();
    const { tick } = world;
    await expect.poll(live.tick).toBeGreaterThan(tick);
    expect(await here()).toEqual(without('lands'));
    expect(errors).toEqual([]);
  });

  it('of a boss that are not in the server any more are said when the beast gets close, and the game goes on', async ({
    expect,
    road,
  }) => {
    const { live, here, errors, open } = road;
    await open(({ part, give: pass, refuse }) => (part === 'ember' ? refuse(404) : pass()));
    const { world } = await live.play(0);
    await expect.poll(here).toEqual(ROAD);
    const banner = () => live.page.$eval('#banner', (el) => el.textContent);
    expect(await banner()).not.toContain(NEWER);
    walks(world, CLOSE);
    await expect.poll(banner).toContain(NEWER);
    const { tick } = world;
    await expect.poll(live.tick).toBeGreaterThan(tick);
    await expect.poll(here).toEqual([...ROAD, 'bane', 'boss', 'epilogue', 'pass'].toSorted());
    expect(errors).toEqual([]);
  });

  it('that have arrived are not asked for again when a newer version takes them away', async ({ expect, road }) => {
    const { live, here, errors, open } = road;
    let newer = false;
    await open(({ give: pass, refuse }) => (newer ? refuse(404) : pass()));
    const { world } = await live.play(0);
    await expect.poll(here).toEqual(ROAD);
    newer = true;
    const { tick } = world;
    await expect.poll(live.tick).toBeGreaterThan(tick + 30);
    await live.page.evaluate(() => dispatchEvent(new Event('online')));
    expect(await live.page.$eval('#banner', (el) => el.textContent)).not.toContain(NEWER);
    expect(await here()).toEqual(ROAD);
    expect(errors).toEqual([]);
  });
});
