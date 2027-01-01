import { mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Page } from 'puppeteer-core';
import { BEAST, Biome, EnemyKind, Leg, type BiomeId } from '../../packages/shared/src/index.ts';
import { OF_THE_ROAD } from '../../packages/client/src/coming.ts';
import type { Later } from '../../packages/client/src/download.ts';
import { SCENARIOS } from '../../packages/shared/src/scenarios.ts';
import { openBrowser, type OpenBrowser } from '../ver/browser.ts';
import { Live } from '../ver/live.ts';
import { BIOMES, type Options } from '../ver/options.ts';
import { buildClient } from '../ver/run.ts';
import { ScenarioServer } from '../ver/server.ts';
import { Session } from '../ver/session.ts';
import { judge, type Verdict } from './budgets.ts';
import { installMeter, type Frame } from './page.ts';
import { PLAY_MS, measureFrames } from './run.ts';

const WORK = resolve(import.meta.dirname, '../../.verify/medir-biomas');
const FRAME_MS = 1000 / 60;
/** For a biome to arrive, for the screen to hear that the beast walks there, and for it to walk into it. */
const PATIENCE = { arrives: 20_000, begins: 1000, crosses: 60_000 };
/** Longer than the one left behind stays: see `LINGERS`, in countries.ts. */
const LEAVES_MS = 12_000;

/**
 * The desktop uses the same graphics card, and in one of these minutes it also takes a long frame from a game that stands
 * still. What the crossing itself takes is there every time.
 */
const TIMES = 2;
/**
 * What the machine is busy with only makes a stop longer. What the game does is there every time, so the shortest one of
 * these counts.
 */
const ARRIVALS = 3;
const shortest = (each: readonly number[]) => ({ value: Math.min(...each), note: eachTime(each) });

/** What one of them costs, or the way to the next one. */
export interface Stage {
  name: string;
  verdicts: Verdict[];
}

async function visit<T>(
  { browser, tabs }: OpenBrowser,
  biome: BiomeId,
  look: (
    stage: { session: Session; server: ScenarioServer; url: string } & Awaited<ReturnType<typeof open>>,
  ) => Promise<T>,
): Promise<T> {
  const options: Options = {
    scenario: 'estres',
    steps: [],
    net: null,
    browser: 'chrome',
    size: { width: 1920, height: 1080 },
    biome,
  };
  const server = new ScenarioServer(join(WORK, 'cliente'));
  const { page, cdp } = await open(tabs, options);
  try {
    const url = await server.listen();
    const session = new Session(browser, page, server, options, WORK);
    session.paint = 'all';
    session.music = false;
    await session.open(url, SCENARIOS.estres, false);
    const seen = await look({ session, server, url, page, cdp });
    const errors = [...session.consoleErrors, ...server.errors];
    if (errors.length > 0) throw new Error(`el juego falla mientras se mide: ${errors[0]}`);
    return seen;
  } finally {
    await page.close();
    server.close();
  }
}
async function open(tabs: OpenBrowser['tabs'], { size }: Options) {
  const page = await tabs.newPage();
  await page.setViewport({ ...size, deviceScaleFactor: 1 });
  const cdp = await page.createCDPSession();
  await page.evaluateOnNewDocument(installMeter);
  return { page, cdp };
}

/**
 * Its drawings arrive, are painted and go to the graphics card, and then the game says that the beast walks there. In a
 * journey they are asked for at the stop before: a land that is not there by then comes in the dark, without a border.
 */
async function arrive(session: Session, server: ScenarioServer, to: BiomeId): Promise<void> {
  await session.evaluate((id) => {
    const countries = window.__ce!.view.countries!,
      want = countries.want.bind(countries),
      next = [id];
    countries.want = (now) => want(now, next);
  }, to);
  const limit = performance.now() + PATIENCE.arrives;
  // Who brings it and who paints it follow the real clock.
  for (;;) {
    await session.advance(FRAME_MS);
    if (await session.evaluate((id) => window.__ce!.view.countries!.get(id) !== null, to)) break;
    if (performance.now() > limit) throw new Error('el bioma no llega');
    await sleep(FRAME_MS / 2);
  }
  server.sail(to);
}

interface Picture {
  uid: number;
  pixelWidth: number;
  pixelHeight: number;
}
/** MB of each picture that is in the graphics card, by its number. */
const pictures = async (page: Page): Promise<Map<number, number>> =>
  new Map(
    await page.evaluate(() => {
      const { texture } = window.__ce!.view.app.renderer as unknown as {
        texture: { managedTextures: readonly (Picture | null)[] };
      };
      // The place of one that is gone may be empty.
      return texture.managedTextures
        .filter((one) => one !== null)
        .map((one): [number, number] => [one.uid, (one.pixelWidth * one.pixelHeight * 4) / 2 ** 20]);
    }),
  );
/** The pictures of that biome, by their number. */
const picturesOf = async (page: Page, biome: BiomeId): Promise<ReadonlySet<number>> => {
  const all = await page.evaluate((id) => {
    const one = window.__ce!.view.countries!.seen!.find((other) => other.id === id);
    return one ? [one.drawings, ...one.painted].map(({ uid }) => uid) : [];
  }, biome);
  if (all.length === 0) throw new Error('no se sabe qué imágenes son del bioma');
  return new Set(all);
};

/**
 * Every frame from that moment until the last of the biome before is out of the screen: both are drawn at once. `kept`: MB
 * of its pictures that are still there once it is gone, and of any other that has come and is not of the next one. The
 * total says nothing: meanwhile the game lets go of the drawings of the bosses that are not of that biome, twenty times as
 * much (`Behind`, in behind.ts).
 */
const cross = (opened: OpenBrowser, from: BiomeId, to: BiomeId): Promise<{ frames: Frame[]; kept: number }> =>
  visit(opened, from, async ({ session, server, page }) => {
    await page.mouse.down();
    await session.advance(PLAY_MS.before);
    // The first one waits for all that the graphics card had still to draw: it is not of this.
    await page.evaluate(() => window.__meter.start(true));
    await session.advance(FRAME_MS * 2);
    await page.evaluate(() => window.__meter.start(true));
    const before = await pictures(page),
      behind = await picturesOf(page, from);
    await arrive(session, server, to);
    const crosses = (): Promise<boolean> => page.evaluate(() => window.__ce!.view.scenery.crosses);
    for (let ms = 0; !(await crosses()); ms += FRAME_MS) {
      if (ms > PATIENCE.begins) throw new Error('la bestia no pasa al otro bioma');
      await session.advance(FRAME_MS);
    }
    for (let ms = 0; await crosses(); ms += 500) {
      if (ms > PATIENCE.crosses) throw new Error('el paso no termina');
      await session.advance(500);
    }
    const frames = await page.evaluate(() => window.__meter.stop());
    await session.advance(LEAVES_MS);
    const ahead = await picturesOf(page, to);
    const left = [...(await pictures(page))].filter(([uid]) => behind.has(uid) || !(before.has(uid) || ahead.has(uid)));
    return { frames, kept: left.reduce((sum, [, size]) => sum + size, 0) };
  });

/**
 * The longest that the game is stopped by something that is not a frame while a biome arrives. Apart from `cross`, which
 * waits for the graphics card in each frame: here it has to be busy, as when people play, or asking it for something
 * would look cheap.
 */
const stops = (opened: OpenBrowser, from: BiomeId, to: BiomeId): Promise<number> =>
  visit(opened, from, async ({ session, server, page }) => {
    await session.advance(PLAY_MS.before);
    await page.evaluate(() => {
      window.__meter.start(false);
      window.__meter.watch();
    });
    await arrive(session, server, to);
    return page.evaluate(() => window.__meter.blocked());
  });

/**
 * As `stops`, when what draws the biomes arrives in the middle of a game, until the first one is seen. With the real
 * clock, so the frames count too, and in a browser that has drawn none: the card keeps what it has already prepared.
 */
async function joins(): Promise<number> {
  rmSync(join(WORK, 'nuevo'), { recursive: true, force: true, maxRetries: 3 });
  const opened = await openBrowser({ browser: 'chrome', size: { width: 1920, height: 1080 } }, join(WORK, 'nuevo'));
  const live = new Live(opened.browser, join(WORK, 'cliente'));
  try {
    let give: (() => void) | null = null;
    live.meet((path, _, pass) => {
      if (give || !/\/assets\/lands-/.test(path)) pass();
      else give = pass;
    });
    await live.open(async (page) => {
      await page.evaluateOnNewDocument(installMeter);
    }, true);
    await live.play(0);
    const { page } = live;
    await page.waitForFunction(() => window.__ce!.game!.latest!.tick > 30);
    if (!give) throw new Error('nadie ha pedido lo que dibuja los biomas');
    await page.evaluate(() => window.__meter.watch());
    (give as () => void)();
    await page.waitForFunction(() => window.__ce!.view.countries?.get(0));
    await sleep(500);
    return await page.evaluate(() => window.__meter.blocked());
  } finally {
    await live.close();
    await opened.close();
  }
}

/** Whoever fights while the pass gets close: as many as can be alive at once with four players. */
const CROWD = 48;

/** What there is without any part that arrives, to compare. */
const NOTHING = 'nada que llegue';
/**
 * The longest that the game is stopped by each part that arrives on the way, of the code and of the drawings: in the
 * middle of a night, with four players and all the enemies that there can be. As in `joins`, with the real clock and with
 * the frames, in a browser that has drawn none of it. One is given each time, and the rest wait. `NOTHING` is what is
 * there without any: the frames and what the browser does on its own, which is most of what the others say.
 */
async function approaches(): Promise<Map<string, number>> {
  rmSync(join(WORK, 'cerca'), { recursive: true, force: true, maxRetries: 3 });
  const opened = await openBrowser({ browser: 'chrome', size: { width: 1920, height: 1080 } }, join(WORK, 'cerca'));
  const live = new Live(opened.browser, join(WORK, 'cliente'));
  try {
    const held: { name: string; pass: () => void }[] = [];
    let holds = false;
    live.meet((path, _, pass) => {
      const [, name, kind] = /\/assets\/(\w+)-.*\.(js|webp)$/.exec(path) ?? [];
      if (holds && name) held.push({ name: `${name} (${kind === 'js' ? 'código' : 'dibujos'})`, pass });
      else pass();
    });
    await live.open(async (page) => {
      await page.evaluateOnNewDocument(installMeter);
    }, true);
    const { world } = await live.play(3);
    const { page } = live;
    const isQuiet = (): boolean => {
      const { parts, view } = window.__ce!;
      return [...(parts as Later<string>[]), view.later as unknown as Later<string>].every((one) => !one['running']);
    };
    await page.waitForFunction(
      (least) => window.__ce!.parts!.length > 2 && window.__ce!.game!.latest!.tick > least,
      {},
      30,
    );
    await page.waitForFunction(isQuiet);
    holds = true;
    const took = new Map<string, number>();
    const longest = async (arrive: () => void): Promise<number> => {
      await page.evaluate(() => window.__meter.watch());
      arrive();
      await sleep(500);
      return page.evaluate(() => window.__meter.blocked());
    };
    const step = world.step.bind(world);
    // The same night goes on, and nobody dies in it.
    world.step = () => {
      Object.assign(world, { night: true, clock: 100, beastHp: BEAST.hp });
      for (const p of world.players.values()) p.hp = 100;
      while (world.enemies.length < CROWD) world.spawnEnemy(EnemyKind.Tick, 200, world.enemies.length * 6 - 140);
      step();
    };
    await sleep(500);
    took.set(NOTHING, await longest(() => {}));
    for (const biome of [Biome.Forest, Biome.Volcano, Biome.Ice]) {
      Object.assign(world, { route: biome, biome, leg: Leg.Pass });
      // The code and the drawings come at the same time, each one by its way.
      for (let idle = 0; idle < 10;) {
        const next = held.shift();
        if (!next) {
          idle++;
          await sleep(100);
          continue;
        }
        idle = 0;
        // What is heard and the biome have their own: here they only pass.
        const counts = !OF_THE_ROAD.code.some((one) => next.name.startsWith(`${one} `));
        await sleep(100);
        const ms = await longest(next.pass);
        if (counts) took.set(next.name, ms);
      }
    }
    return took;
  } finally {
    await live.close();
    await opened.close();
  }
}

const eachTime = (all: readonly number[]): string => `cada vez: ${all.map((ms) => ms.toFixed(1)).join(' y ')}`;

/** What it costs to draw each biome with the load of `estres`, and to go from each one to the next. */
export async function measureBiomes(): Promise<{ renderer: string; stages: Stage[] }> {
  rmSync(WORK, { recursive: true, force: true });
  mkdirSync(WORK, { recursive: true });
  const all = Object.entries(BIOMES);
  let opened: OpenBrowser | undefined,
    renderer = '';
  try {
    await buildClient(join(WORK, 'cliente'), { maps: false });
    const first: number[] = [];
    for (let time = 0; time < ARRIVALS; time++) first.push(await joins());
    const stages: Stage[] = [{ name: 'llegan', verdicts: judge({ arrival: shortest(first) }, false) }];
    const near: Map<string, number>[] = [];
    for (let time = 0; time < ARRIVALS; time++) near.push(await approaches());
    for (const name of near[0].keys()) {
      const each = near.map((took) => took.get(name) ?? NaN);
      stages.push({ name, verdicts: judge({ approach: shortest(each) }, false) });
    }
    opened = await openBrowser({ browser: 'chrome', size: { width: 1920, height: 1080 } }, join(WORK, 'perfil'));
    for (const [name, biome] of all)
      stages.push(
        await visit(opened, biome, async ({ session, url, page, cdp }) => {
          renderer = session.renderer;
          const how = { url, dist: join(WORK, 'cliente'), gpu: true, play: PLAY_MS };
          return { name, verdicts: judge((await measureFrames(page, cdp, session, how)).measures, false) };
        }),
      );
    for (const [i, [name, from]] of all.entries()) {
      const [next, to] = all[(i + 1) % all.length];
      const crossings: Awaited<ReturnType<typeof cross>>[] = [],
        arrivals: number[] = [];
      for (let time = 0; time < TIMES; time++) {
        crossings.push(await cross(opened, from, to));
        arrivals.push(await stops(opened, from, to));
      }
      const longest = crossings.map(({ frames }) => Math.max(...frames.map(({ image }) => image)));
      const measures = {
        crossing: { value: Math.min(...longest), note: eachTime(longest) },
        // The worst one: what the game waits for depends on what the graphics card has to do then.
        arrival: { value: Math.max(...arrivals), note: eachTime(arrivals) },
        draws: { value: Math.max(...crossings.flatMap(({ frames }) => frames.map(({ draws }) => draws))) },
        kept: { value: Math.max(...crossings.map(({ kept }) => kept)) },
      };
      stages.push({ name: `de ${name} a ${next}`, verdicts: judge(measures, false) });
    }
    return { renderer, stages };
  } finally {
    await opened?.close().catch(() => {});
    rmSync(WORK, { recursive: true, force: true, maxRetries: 3 });
  }
}
