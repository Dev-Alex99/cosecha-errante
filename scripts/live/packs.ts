import { readFileSync, rmSync } from 'node:fs';
import type { IncomingMessage, RequestListener, ServerResponse } from 'node:http';
import { join, resolve } from 'node:path';
import type { HTTPRequest, Page } from 'puppeteer-core';
import { afterAll, beforeAll, describe, test } from 'vitest';
import type { Frame } from '../../packages/client/src/art/atlas.ts';
import { PACKS } from '../../packages/client/src/art/drawing.ts';
import {
  OF_EACH_BOSS,
  OF_THE_PASS,
  OF_THE_ROAD,
  OF_THE_SCENE,
  OF_THE_VILLAGE,
} from '../../packages/client/src/coming.ts';
import outlines from '../../packages/client/src/art/packed/outlines.json' with { type: 'json' };
import ofOnion from '../../packages/client/src/art/packed/outlines-onion.json' with { type: 'json' };
import {
  BEAST,
  Biome,
  Boss,
  USUAL_SEEDS,
  Crop,
  DAY_TICKS,
  EnemyKind,
  Leg,
  STRETCHES,
  Stage,
  type BiomeId,
  type World,
} from '../../packages/shared/src/index.ts';
import type { Outline } from '../../packages/client/src/art/sheet.ts';
import type { Later } from '../../packages/client/src/download.ts';
import type { OpenBrowser } from '../ver/browser.ts';
import { Live, loaded, raiseWorkshop } from '../ver/live.ts';
import { parseOptions } from '../ver/options.ts';
import type { Drawable } from '../ver/page.ts';
import { ver } from '../ver/run.ts';
import { sharedBrowser, sharedClient } from '../ver/shared.ts';

/** The drawings that arrive once the game has started, over a network that does not bring them as it should. */

let opened: OpenBrowser, dist: string;
beforeAll(async () => {
  dist = await sharedClient();
  opened = await sharedBrowser();
}, 60_000);
afterAll(() => opened.close());

const [, ...REST] = PACKS;
/** Those of a game. The ones of the scene that opens it have their own tests: see entrance.ts. */
const LATER = REST.filter((name) => !(OF_THE_SCENE as readonly string[]).includes(name));
/** Those that are asked for when a game starts. */
const ROAD = OF_THE_ROAD.drawings;
/** After them, at the pass of the forest, of the volcano, of the ice and at the last one, where the Queen comes back too. */
const ENDS = [
  [Biome.Forest, 0, [...OF_THE_PASS.drawings, ...OF_EACH_BOSS[Boss.NestQueen].drawings, ...OF_THE_VILLAGE.drawings]],
  [Biome.Volcano, 1, OF_EACH_BOSS[Boss.EmberColossus].drawings],
  [Biome.Ice, 1, OF_EACH_BOSS[Boss.WhiteHunger].drawings],
  [Biome.Ice, STRETCHES - 1, OF_EACH_BOSS[Boss.LastQueen].drawings],
] as const;
/** The beast is at the pass of that biome. */
const atThePass = (world: World, biome: BiomeId = Biome.Forest, stretch = 0): object =>
  Object.assign(world, { route: biome, biome, stretch, distance: BEAST.journey, leg: Leg.Pass });
/** The one of the biome comes as well, and it has its own tests. */
type GamePack = (typeof PACKS)[number];
const PICTURE = /\/(\w+)-[^/]*\.webp$/;

interface Road {
  live: Live;
  /** The pictures that the page has asked for, in order. */
  asked: GamePack[];
  /** What happens with the next one that it asks for. Without it, it goes on as usual. */
  meet: (what: (name: GamePack, request: HTTPRequest) => void) => void;
  /** Whether that enemy is seen with its drawing, or still as a plain shape. */
  drawn: (clip: string) => Promise<boolean>;
}

/** Which of them have arrived. Meanwhile there is an outline, which has one frame, or nothing at all. */
const drawnOf = (page: Page, clips: string[]): Promise<boolean[]> =>
  page.evaluate(
    (all) =>
      all.map(({ clip, least }) => {
        const { timeline, layers } = window.__ce!.view.assets.clip(clip);
        return timeline.ends.length > least && Boolean(layers.body?.[0]);
      }),
    clips.map((clip) => ({ clip, least: clip.split('.')[0] in { ...outlines, ...ofOnion } ? 1 : 0 })),
  );

const it = test.extend<{ road: Road }>({
  road: async ({ onTestFinished }, use) => {
    const live = new Live(opened.browser, dist);
    onTestFinished(() => live.close());
    await live.open();
    const { page } = live;
    const asked: GamePack[] = [];
    let handle = (_: GamePack, request: HTTPRequest): void => void request.continue();
    await page.setRequestInterception(true);
    page.on('request', (request) => {
      const name = PICTURE.exec(request.url())?.[1] as GamePack | undefined;
      if (!name || !PACKS.includes(name)) {
        void request.continue();
        return;
      }
      asked.push(name);
      handle(name, request);
    });
    await use({
      live,
      asked,
      meet: (what) => (handle = what),
      drawn: async (clip) => (await drawnOf(page, [clip]))[0],
    });
  },
});

/** The first time that the server gives those pictures, they are cut there. Returns the packs that it is asked for. */
function damage(live: Live, cuts: Partial<Record<GamePack, number>>): string[] {
  const { http } = live.server;
  const [answer] = http.listeners('request') as RequestListener[];
  const asked: string[] = [];
  http.removeAllListeners('request');
  http.on('request', (req: IncomingMessage, res: ServerResponse) => {
    const name = PICTURE.exec(req.url!)?.[1] as GamePack | undefined;
    const cut = name && cuts[name];
    if (name && PACKS.includes(name)) asked.push(name);
    if (!name || !cut || asked.filter((one) => one === name).length > 1) {
      answer(req, res);
      return;
    }
    const whole = readFileSync(join(dist, req.url!));
    const part = whole.subarray(0, whole.length * cut);
    // As the real one: whole for whoever only looks at its size, and to be kept for ever.
    const kept = { 'cache-control': 'public, max-age=31536000, immutable', 'content-length': part.length };
    res.writeHead(200, { 'content-type': 'image/webp', ...kept }).end(part);
  });
  return asked;
}

/** One that is seen all the time in each pack. */
const SEEN: Readonly<Record<(typeof LATER)[number], string>> = {
  crafts: 'gear.sling',
  day: 'tick.walk',
  waking: 'waking-corn.rises',
  awakened: 'awakened-corn.walk',
  night: 'wasp.fly',
  onion: 'onion.ripe',
  pass: 'pass.crag',
  boss: 'nest-queen.walk',
  turns: 'queen-turns.lay',
  freed: 'freed-queen.run',
  ember: 'ember-colossus.walk',
  molten: 'molten.flow',
  hunger: 'white-hunger.walk',
  blizzard: 'blizzard.stalk',
  famine: 'famine.walk',
  return: 'last-queen.walk',
  feast: 'last-feast.eat',
  revenge: 'last-freed.run',
  fury: 'last-fury.stuck',
  farewell: 'last-end.die',
  village: 'village.hill',
  entrance: 'colossus.shell',
  vistas: 'sleeper.fire',
};

it.concurrent('are not there with --sin-partes, and nothing else changes', async ({ expect }) => {
  const acceptSoftware = Boolean(process.env.CI);
  const out = (name: string): string => resolve(import.meta.dirname, '../../.verify/packs-test', name);
  const [plain, drawn] = [['--sin-partes'], []].map(async (flags, i) => {
    const options = parseOptions(['enemigos', '--tam', '640x360', '--pasos', 'esperar:100', ...flags]);
    const { dir } = await ver(options, { dist, open: sharedBrowser, out: out(String(i)), acceptSoftware });
    return ['01.png', 'estado.json'].map((file) => readFileSync(join(dir, file)));
  });
  const [[plainPicture, plainState], [picture, state]] = await Promise.all([plain, drawn]);
  expect(plainPicture.equals(picture)).toBe(false);
  expect(JSON.parse(plainState.toString()).enemigos).toEqual(JSON.parse(state.toString()).enemigos);
  rmSync(out(''), { recursive: true, force: true });
});

/** Every drawing has arrived or was given up. */
const settled = async (page: Page): Promise<void> => {
  await page.waitForFunction(() => !(window.__ce!.view.later as unknown as Later<string>)['running']);
};

describe.concurrent('the drawings that arrive later', { timeout: 60_000 }, () => {
  it('are asked for when the game starts, and nobody waits for those that never come', async ({ expect, road }) => {
    const { live, asked, meet, drawn } = road;
    const errors: unknown[] = [];
    live.page.on('pageerror', (error) => errors.push(error));
    // Neither yes nor no: its time passes. Not on the clock, or on a busy machine it would be over before it was asked for.
    meet(() => void live.page.evaluate(() => dispatchEvent(new Event('patience-ends'))));
    expect(await live.page.evaluate(() => performance.getEntriesByType('resource').map(({ name }) => name))).toEqual(
      expect.not.arrayContaining([expect.stringMatching(new RegExp(`/(${LATER.join('|')})-[^/]*\\.webp$`))]),
    );
    await live.hurry();
    // Only the downloads that nobody waits for use it, and here none of them has to come.
    await live.page.evaluate(() => {
      AbortSignal.timeout = () => {
        const patience = new AbortController();
        const end = (): void => patience.abort(new DOMException('', 'TimeoutError'));
        addEventListener('patience-ends', end, { once: true });
        return patience.signal;
      };
    });
    const { world } = await live.play(0);
    const { tick } = world;
    for (const kind of [EnemyKind.Tick, EnemyKind.Corn, EnemyKind.Wasp]) world.spawnEnemy(kind, 90, 40);
    await expect.poll(live.tick).toBeGreaterThan(tick + 30);
    // Each one has its time, and then it is the turn of the next.
    await expect.poll(() => asked.slice(0, ROAD.length + 1)).toEqual([...ROAD, 'day']);
    expect(await Promise.all(LATER.map((name) => drawn(SEEN[name])))).toEqual(LATER.map(() => false));
    expect(errors).toEqual([]);
  });

  it('are seen meanwhile: each one with its colour, its shadow and another shape while it warns', async ({
    expect,
    road,
  }) => {
    const { live } = road;
    const shapes = await live.page.evaluate(
      (all) => {
        const { assets } = window.__ce!.view;
        /** Of its picture, how much has that colour, or any. */
        const look = (frame: Frame | null | undefined, color?: string) => {
          const { source, frame: at } = frame!.texture;
          const { data } = (source.resource as HTMLCanvasElement)
            .getContext('2d')!
            .getImageData(at.x, at.y, at.width, at.height);
          let count = 0;
          for (let i = 0; i < data.length; i += 4) {
            const own = `#${[...data.subarray(i, i + 3)].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
            if (data[i + 3] > 0 && (!color || own === color)) count++;
          }
          return { width: at.width, height: at.height, part: count / (at.width * at.height) };
        };
        return Object.entries(all).map(([entity, { color, clips, blows, ground }]) => {
          // Of what only warns, once it has: until then, it is another shape.
          const still = assets.clip(`${entity}.${clips[0] ?? blows[0]}`).layers;
          const warning = blows.length > 0 ? assets.clip(`${entity}.${blows[0]}`).layers.body![0] : null;
          return {
            entity,
            // Of whoever only strikes, the last one: before it, there is its warning.
            body: look(still.body!.at(-1)!, color),
            ground: ground ? look(still.ground![0]) : null,
            warning: warning && look(warning, color),
          };
        });
      },
      outlines as Record<string, Outline>,
    );
    expect(shapes).toHaveLength(Object.keys(outlines).length);
    const badlySeen = shapes.filter(
      ({ body, ground, warning }) =>
        body.part < 0.3 ||
        (ground && ground.part < 0.6) ||
        (warning && (warning.part < 0.3 || warning.height > body.height * 0.7 || warning.width < body.width * 1.2)),
    );
    expect(badlySeen).toEqual([]);
    // Those that attack, with two drawings of the Rescoldo, three of the White Hunger and its frost, four more of the
    // Queens and the way that they run over, and the plant of each crop while it takes the breath with which it wakes up.
    expect(shapes.filter(({ warning }) => warning).length).toBe(19 + USUAL_SEEDS.length);
  });

  it('take the place of the plain shapes in the middle of the game, one pack after another', async ({
    expect,
    road,
  }) => {
    const { live, asked, meet, drawn } = road;
    const waiting: HTTPRequest[] = [];
    meet((_, request) => void waiting.push(request));
    const uploaded = await live.page.evaluateHandle(() => {
      const { texture } = window.__ce!.view.app.renderer;
      const upload = texture.initSource.bind(texture),
        sources: unknown[] = [];
      texture.initSource = (source) => {
        sources.push(source);
        return upload(source);
      };
      return sources;
    });
    const ready = (clip: string) =>
      uploaded.evaluate(
        (sources, name) => sources.includes(window.__ce!.view.assets.clip(name).layers.body![0]!.texture.source),
        clip,
      );
    const { world } = await live.play(0);
    let arrived = 0;
    const arrive = async (name: (typeof LATER)[number]): Promise<void> => {
      const i = arrived++;
      await expect.poll(() => waiting.length).toBe(i + 1);
      const { tick } = world;
      await expect.poll(live.tick).toBeGreaterThan(tick);
      expect(await drawn(SEEN[name])).toBe(false);
      void waiting[i].continue();
      await expect.poll(() => drawn(SEEN[name])).toBe(true);
      // Before anybody needs it: it would be noticed in the middle of a fight.
      expect(await ready(SEEN[name])).toBe(true);
    };
    for (const name of ROAD) await arrive(name);
    for (const [biome, stretch, packs] of ENDS) {
      // Until then, nobody asks for them.
      expect(asked).toHaveLength(arrived);
      atThePass(world, biome, stretch);
      for (const name of packs) await arrive(name);
    }
    // What the workshop makes, as soon as it stands.
    expect(asked).toHaveLength(arrived);
    raiseWorkshop(world);
    await arrive('crafts');
    // All of them but that of the onion, which nobody carries here.
    expect(asked.toSorted()).toEqual(LATER.filter((name) => name !== 'onion').toSorted());

    // From here on everything is seen as it was drawn, and nothing of it depends on its place in the atlas: see `crisp`.
    for (const kind of [EnemyKind.Tick, EnemyKind.Corn, EnemyKind.Wasp]) world.spawnEnemy(kind, 90, 40);
    world.spawnEnemy(EnemyKind.NestQueen, -60, 40)!.state = 'walk';
    world.spawnEnemy(EnemyKind.EmberColossus, 60, -40)!.state = 'walk';
    // The same one without its crust is another pack.
    Object.assign(world.spawnEnemy(EnemyKind.EmberColossus, 120, 40)!, { state: 'flow', brood: 3 });
    // And each phase of this one, from which it goes on to the next with its life.
    for (const [x, state, brood] of [
      [0, 'walk', 0],
      [-120, 'stalk', 3],
      [140, 'starve', 6],
    ] as const) {
      Object.assign(world.spawnEnemy(EnemyKind.WhiteHunger, x, 70)!, {
        state,
        brood,
        cooldown: DAY_TICKS,
        dx: DAY_TICKS,
      });
    }
    world.plots[0] = { stage: Stage.Restless, crop: Crop.Corn, t: 0, patience: 1, compost: false, frozen: false };
    const looked = (...clips: string[]) =>
      live.page.evaluate((names) => {
        const { app, assets } = window.__ce!.view;
        const sources = names.map((name) => assets.clip(name).layers.body!.find((frame) => frame)!.texture.source);
        const seen = sources.map(() => 0),
          blurred: string[] = [];
        const look = ({ texture, roundPixels, children }: Drawable): void => {
          const pack = sources.findIndex((source) => source === texture?.source);
          if (pack >= 0) seen[pack]++;
          if (pack >= 0 && !roundPixels) blurred.push(names[pack]);
          children.forEach(look);
        };
        look(app.stage);
        return { everyPack: seen.every((count) => count > 0), blurred };
      }, clips);
    const seen = { everyPack: true, blurred: [] };
    // Those of a boss that was left behind some seconds ago are gone, and at its pass they are asked for again. What the
    // Queens do once in a fight has its scenes in `pnpm ver`: here, what is seen all the time.
    meet((_, request) => void request.continue());
    const { village, day, waking, awakened, night, pass, boss, ember, molten, hunger, blizzard, famine } = SEEN;
    for (const [biome, clips] of [
      [Biome.Forest, ['land.lit', day, waking, awakened, night, pass, boss]],
      [Biome.Volcano, [ember, molten]],
      [Biome.Ice, [hunger, blizzard, famine]],
    ] as const) {
      atThePass(world, biome);
      await expect.poll(() => looked(...clips)).toEqual(seen);
    }
    // The beast is never at a pass and at the village.
    Object.assign(world, { leg: Leg.Village, clock: DAY_TICKS / 2 });
    await expect.poll(() => looked(village)).toEqual(seen);
  });

  it('are first those of the fight for whoever reloads in the middle of it', async ({ expect, road }) => {
    const { live, asked, drawn } = road;
    const { world } = await live.play(0);
    await expect.poll(live.tick).toBeGreaterThan(0);
    atThePass(world, Biome.Volcano);
    Object.assign(world, { leg: Leg.LastNight, night: true });
    world.spawnEnemy(EnemyKind.EmberColossus, 60, 0, true);
    await expect.poll(() => asked).toContain(OF_THE_VILLAGE.drawings[0]);
    await settled(live.page);
    asked.length = 0;
    await live.page.reload();
    await loaded(live.page);
    await expect.poll(() => drawn(SEEN.ember)).toBe(true);
    await expect.poll(() => asked.length).toBeGreaterThan(5);
    expect(asked.slice(0, 5)).toEqual(['start', 'pass', 'ember', 'molten', ROAD[0]]);
  });

  it('are asked for again if they fail, after the rest', async ({ expect, road }) => {
    const { live, asked, meet, drawn } = road;
    const days: HTTPRequest[] = [];
    meet((name, request) => {
      if (name !== 'day') void request.continue();
      else if (days.push(request) === 1) void request.respond({ status: 503 });
    });
    await live.hurry();
    await live.play(0);
    await expect.poll(() => days.length).toBe(2);
    expect(await Promise.all(ROAD.map((name) => drawn(SEEN[name])))).toEqual(ROAD.map((name) => name !== 'day'));
    void days[1].continue();
    await expect.poll(() => drawn(SEEN.day)).toBe(true);
    expect(asked).toEqual([...ROAD, 'day']);
  });

  it('that were given up are asked for again at midday', async ({ expect, road }) => {
    const { live, asked, meet, drawn } = road;
    await live.hurry();
    // They are asked for from the lobby on, and the start of the game asks again for what was given up there. None is
    // lost before it, however long the lobby takes, so that all three times belong to the same round.
    const started = live.play(0);
    meet((name, request) => void (name === 'day' ? started.then(() => request.abort()) : request.continue()));
    const { world } = await started;
    const times = (): number => asked.filter((name) => name === 'day').length;
    await expect.poll(times).toBe(3);
    await settled(live.page);
    meet((_, request) => void request.continue());
    world.clock = Math.round(DAY_TICKS * 0.6);
    await expect.poll(() => drawn(SEEN.day)).toBe(true);
    expect(times()).toBe(4);
  });

  it('that come damaged are not taken for good, nor given again by the browser', async ({ expect, onTestFinished }) => {
    const live = new Live(opened.browser, dist);
    onTestFinished(() => live.close());
    // Also the first one, without which there is no game.
    const asked = damage(live, { start: 0.5, day: 0.5, night: 0.9 });
    await live.open();
    await live.hurry();
    await live.play(0);
    const drawn = () =>
      drawnOf(
        live.page,
        ROAD.map((name) => SEEN[name]),
      );
    await expect.poll(drawn).toEqual(ROAD.map(() => true));
    expect(asked).toEqual(['start', 'start', ...ROAD, 'day', 'night']);
  });

  it('that are not in the server any more are said once, and asked for again with the network or another game', async ({
    expect,
    road,
  }) => {
    const { live, asked, meet, drawn } = road;
    const { page } = live;
    let last: HTTPRequest | undefined;
    const times = (): number => asked.filter((name) => name === 'day').length;
    meet((name, request) => {
      if (name !== 'day') void request.continue();
      else if (times() === 3) last = request;
      else void request.respond({ status: 404 });
    });
    const banner = () => page.$eval('#banner', (el) => (el.classList.contains('show') ? el.textContent : ''));
    const menus = () => page.$$eval('dialog[open]', (all) => all.map(({ id }) => id));
    await live.hurry();
    const { world } = await live.play(0);
    await expect.poll(() => last).toBeDefined();
    // Behind a menu nobody would read it, and it is said only once.
    await page.keyboard.press('Escape');
    await page.click('#pauseVolume');
    expect(await menus()).toEqual(['pause', 'volume']);
    void last!.respond({ status: 404 });
    await settled(page);
    for (const left of [['pause', 'volume'], ['pause']]) {
      expect(await menus()).toEqual(left);
      expect(await banner()).not.toContain('Hay una versión nueva del juego');
      await page.keyboard.press('Escape');
    }
    await expect.poll(banner).toContain('Hay una versión nueva del juego');
    expect(times()).toBe(3);
    const { tick } = world;
    await expect.poll(live.tick).toBeGreaterThan(tick);

    await page.evaluate(() => {
      document.querySelector('#banner')!.classList.remove('show');
      dispatchEvent(new Event('online'));
    });
    await expect.poll(times).toBe(6);
    // Until the last one is given up, another game does not ask for it again.
    await settled(page);
    await expect.poll(banner).not.toContain('versión nueva');

    meet((_, request) => void request.continue());
    world.hurtBeast(world.beastHp);
    await page.waitForSelector('#lobby.ready');
    expect(await drawn(SEEN.day)).toBe(false);
    await page.click('#go');
    await expect.poll(() => drawn(SEEN.day)).toBe(true);
    expect(times()).toBe(7);
  });
});
