import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  BEAST,
  Biome,
  DASH,
  ENEMIES,
  EnemyKind,
  FROST,
  LAVA,
  Leg,
  NO_OWNER,
  PLOTS,
  SLAM_RADIUS,
  TEARS,
  Shot,
  sec,
  type BiomeId,
  type World,
} from '../../packages/shared/src/index.ts';
import { SCENARIOS, type Scenario } from '../../packages/shared/src/scenarios.ts';
import { SOFTWARE_GPU, openBrowser, type OpenBrowser } from '../ver/browser.ts';
import type { Options } from '../ver/options.ts';
import { buildClient } from '../ver/run.ts';
import { ScenarioServer } from '../ver/server.ts';
import { Session } from '../ver/session.ts';
import { AIMS_FROM, aimedAt } from './aimed.ts';
import { SIGHT_NAMES, type Sight } from './color.ts';
import {
  edgeContrast,
  legibility,
  litShare,
  outline,
  shimmer,
  stands,
  type Body,
  type Box,
  type Legibility,
} from './measure.ts';
import { takePicture, type Picture } from './picture.ts';
import { change, asLast, DAYBREAK, NIGHTFALL, PEELED, PUMPKIN, WASPS, warningAt, turningAt } from './scenes.ts';
import { ringApart } from './wick.ts';

const ROOT = resolve(import.meta.dirname, '../..');
/** At this size a unit of the world takes two whole pixels, and the screen shows 640x360 of them. */
const SIZE = { width: 1280, height: 720 };
const FRAME_MS = 33;

/** Inside the shell. The player walks through it, but takes little of it. */
const FLOOR: Box = { x: -150, y: -90, width: 350, height: 200 };
const FILM_FRAMES = 20;
/** Dusk lasts three seconds, and so does dawn. */
export const DUSK = { moments: 12, every: 250 };
/** The same, for whoever needs fewer pictures. */
export const HALF_DUSK = { moments: 6, every: 500 };
/** What is seen of a dawn. `waits`: until the light has gone over the first of them. `settles`: until nothing is left of it. */
const DAWN = { waits: 250, moments: 10, every: 250, settles: 3000 };
/** Around the team of `juntos`: what the light of one player reaches. */
const AROUND: Box = { x: -44, y: -40, width: 176, height: 148 };

export interface Results {
  renderer: string;
  legibility: {
    night: Record<Sight, Legibility>;
    /** The same enemies under the red sky of the last night. */
    last: Record<Sight, Legibility>;
    fight: Record<Sight, Legibility>;
    /** Awakened onions, from the one with all its layers to the one with none. */
    onions: Record<Sight, Legibility>;
    dusk: Record<Sight, Legibility>[];
  };
  /** Wasps, which are of the colour that somebody who does not see blue takes for that of the floor as the night falls. */
  wasps: Record<Sight, Legibility>[];
  /** The same while the night ends and some of them are left, and a while later, when it is only day. */
  dawn: { rises: Record<Sight, Legibility>[]; day: Record<Sight, Legibility>[] };
  /** Of the ring of a warning against the floor. */
  warning: { day: Record<Sight, number>; night: Record<Sight, number>; last: Record<Sight, number> };
  /** The same at its worst, while the light goes over it when the night falls and when it ends. */
  turning: { falls: Record<Sight, number>; rises: Record<Sight, number> };
  /**
   * Against the floor of the volcano: the line of the lava that is about to come up, and the pool. `mist`: that line with
   * the tears of an onion over it, against the tears alone. `soak`: with those that water.
   */
  lava: Record<'warns' | 'pool' | 'mist' | 'soak', Record<Sight, number>>;
  /** Against the floor of the lands of ice: the line of what is about to freeze, also with tears over it, and the White Hunger, also with the light of day. */
  ice: Record<'warns' | 'mist' | 'soak' | 'night' | 'day', Record<Sight, number>>;
  /** Against the floor of the last night, in the forest and in the volcano: the sides of the way that the Queen will run. */
  lane: { forest: Record<Sight, number>; volcano: Record<Sight, number> };
  /**
   * Of the ring of a pumpkin with a wick, which is of the team, against the two lines of the blow of an enemy: the two
   * colours that are hardest to tell apart.
   */
  wick: Record<Sight, number>;
  /** Of the outline of each player against the floor by day: the one that is hardest to see. */
  players: Record<Sight, number>;
  /** Of where a gamepad aims, by day: where it is hardest to see. */
  sight: { forest: Record<Sight, number>; volcano: Record<Sight, number>; ice: Record<Sight, number> };
  /** Percentage of the floor that flickers when the camera moves alone and when the player walks. */
  shimmer: { camera: number; walking: number };
  /** Percentage of the floor around the team that looks as by day: for one player, for the four, and for them the last night. */
  lit: { alone: number; together: number; last: number };
}
export type Part = Exclude<keyof Results, 'renderer'>;
export const PARTS: readonly Part[] = [
  'legibility',
  'wasps',
  'dawn',
  'warning',
  'turning',
  'lava',
  'ice',
  'lane',
  'players',
  'sight',
  'shimmer',
  'lit',
  'wick',
];

/** What the tests change, to see a measure fail or to take less time. The command line cannot reach it. */
export interface Lab {
  /** Where the beast walks. Without it, where games start. Null is the meadow, which nobody has to paint. */
  biome?: BiomeId | null;
  work?: string;
  size?: Options['size'];
  /** A client already built, and a browser already open, instead of its own. */
  dist?: string;
  open?: () => Promise<OpenBrowser>;
  /** Changes a copy of the client before it is opened. */
  spoil?: (dist: string) => void;
}

/** Until the line has gone by, and its colours with it. */
const CROSSES = { moments: 7, every: 200 };

/** On a bed of the volcano, in its last night, which is when it is called. */
const POOL = { ...PLOTS[1], rx: LAVA.rx, ry: LAVA.ry };
/** What an onion leaves there, after the warning: whoever comes last goes over the rest of its layer. */
type Cloud = typeof Shot.Tears | typeof Shot.WaterTears;
const weep = (w: World, { x, y }: { x: number; y: number }, kind: Cloud = Shot.Tears): void => {
  w.launch({ kind, owner: 0, x, y, vx: 0, vy: 0, life: TEARS.lasts, damage: 0, hits: 1 });
};
/**
 * How far from there another warning is seen through the same tears, that make way for it, and does not touch the place
 * that is measured: what the line of the first one is compared with.
 */
const ASIDE_OF = 2 * TEARS.rx - 1;
const lavaAt = (kind: typeof Shot.Swell | typeof Shot.Lava | null, wet: Cloud | null = null): Scenario => ({
  seed: 7,
  players: 1,
  setUp(w) {
    w.setRoute(Biome.Volcano);
    w.start();
    w.enemies = [];
    Object.assign(w, { leg: Leg.LastNight, distance: BEAST.journey, night: true, clock: sec(5) });
    const { x, y } = POOL;
    // As soon as it starts: later there is more to see each time.
    if (kind !== null) w.launch({ kind, owner: NO_OWNER, x, y, vx: 0, vy: 0, life: LAVA.warns, damage: 0, hits: 1 });
    if (wet === null) return;
    weep(w, POOL, wet);
    // In both pictures: the only difference is the line.
    w.launch({
      kind: Shot.Swell,
      owner: NO_OWNER,
      x: x + ASIDE_OF,
      y,
      vx: 0,
      vy: 0,
      life: LAVA.warns,
      damage: 0,
      hits: 1,
    });
  },
});

/** The same in the lands of ice, away from the beds: there the floor is whole. */
const RIME = { x: 120, y: 60, rx: FROST.rx, ry: FROST.ry };
/** From its mane to its ribs: the rest of it, that is thinner, has as much floor as body. */
const TRUNK = { x: RIME.x, y: RIME.y - 34, rx: 22, ry: 12 };
const iceAt = (night: boolean, put: (w: World) => void = () => {}): Scenario => ({
  seed: 7,
  players: 1,
  setUp(w) {
    w.setRoute(Biome.Ice);
    w.start();
    w.enemies = [];
    Object.assign(w, { leg: Leg.LastNight, distance: BEAST.journey, night, clock: sec(5) });
    put(w);
  },
});
const { x, y } = RIME;
const breath = (w: World, aside = 0): void => {
  w.launch({ kind: Shot.Frost, owner: NO_OWNER, x: x + aside, y, vx: 0, vy: 0, life: FROST.warns, damage: 0, hits: 1 });
};
const hunger = (w: World): void => void Object.assign(w.spawnEnemy(EnemyKind.WhiteHunger, x, y)!, { state: 'choke' });

/** Along a row without beds. She is at one end, and one of its sides is looked at far from her. */
const WAY = { from: -160, to: 150, y: 92 };
/** Milliseconds until the page draws it, and it is not over yet. */
const TOLD = 400;
const SIDE = { x: 30, y: WAY.y - DASH.wide, rx: 60, ry: 1.5 };
const laneAt = (biome: BiomeId): Scenario => ({
  seed: 7,
  players: 1,
  setUp(w) {
    w.setRoute(biome);
    w.start();
    w.enemies = [];
    Object.assign(w, { leg: Leg.LastNight, distance: BEAST.journey, night: true, clock: sec(5) });
    // She has decided where she goes, but it is not told yet.
    Object.assign(w.spawnEnemy(EnemyKind.NestQueen, WAY.from, WAY.y)!, { state: 'aim', dx: WAY.to, dy: WAY.y });
  },
});
const tellHerWay = (w: World): void => {
  w.enemies[0].age = 0;
  w.launch({ kind: Shot.Rush, owner: NO_OWNER, x: WAY.to, y: WAY.y, vx: 0, vy: 0, life: sec(1), damage: 0, hits: 1 });
};

const EMPTY_NIGHT: Scenario = {
  seed: 7,
  players: 1,
  setUp(w) {
    w.start();
    Object.assign(w, { day: 2, night: true });
    // Not even the nest of the day: what comes out of it would walk over the floor that is measured.
    w.enemies = [];
  },
};

const TEAM_BY_DAY = change(SCENARIOS.juntos, (w) => void Object.assign(w, { night: false, clock: sec(5) }));
/** The same camera, with the other three far away. */
const ALONE = change(SCENARIOS.juntos, (w) => {
  for (const { id, mover } of w.players.values()) if (id > 0) mover.x = -2000;
});

/** Away from the paths and the plots, where each biome has the most of its own floor. */
const POSTS = [
  { x: 190, y: 60 },
  { x: 190, y: -60 },
  { x: -190, y: -60 },
  { x: -190, y: 60 },
];
/** By day, each one at a post, or where they do not cover any. */
const postedAt = (posts: typeof POSTS): Scenario => ({
  seed: 7,
  players: posts.length,
  setUp(w) {
    w.start();
    w.enemies = [];
    for (const { id, mover } of w.players.values()) Object.assign(mover, posts[id]);
  },
});
const ASIDE = POSTS.map(({ x }) => ({ x, y: 0 }));

const enemiesOf = (w: World): Body[] =>
  w.enemies.map(({ kind, x, y }) => ({ x, y, radius: ENEMIES[kind].radius, lift: ENEMIES[kind].flies ? 13 : 0 }));

export interface Visit {
  session: Session;
  server: ScenarioServer;
  /** Of the whole screen, or only of the part of the floor that will be looked at. */
  picture: (only?: Box, ms?: number) => Promise<Picture>;
}

/**
 * Plays scenarios in the same browser. Their time is moved by hand, so those that are open at once do not notice. With a
 * window of its own, each one also has its own process.
 */
class Studio {
  renderer = '';
  private readonly opened: OpenBrowser;
  private readonly dist: string;
  private readonly work: string;
  private readonly size: Options['size'];
  private readonly biome: BiomeId | null | undefined;

  constructor(opened: OpenBrowser, dist: string, work: string, size: Options['size'], biome?: BiomeId | null) {
    this.biome = biome;
    this.opened = opened;
    this.dist = dist;
    this.work = work;
    this.size = size;
  }

  async visit<T>(scenario: Scenario, look: (visit: Visit) => Promise<T>, biome = this.biome): Promise<T> {
    const { size } = this;
    const options: Options = { scenario: 'juntos', steps: [], net: null, browser: 'chrome', size, biome };
    const server = new ScenarioServer(this.dist);
    const { browser } = this.opened;
    const tabs = await browser.createBrowserContext();
    const page = await tabs.newPage();
    try {
      const url = await server.listen();
      await page.setViewport({ ...this.size, deviceScaleFactor: 1 });
      const session = new Session(browser, page, server, options, this.work);
      session.silent = true;
      await session.open(url, scenario, Boolean(process.env.CI));
      this.renderer = session.renderer;
      const seen = await look({
        session,
        server,
        picture: (only, ms = FRAME_MS) => takePicture(page, session, ms, only),
      });
      const errors = [...session.consoleErrors, ...server.errors];
      if (errors.length > 0) throw new Error(`el juego falla mientras se mide: ${errors[0]}`);
      return seen;
    } finally {
      await tabs.close();
      server.close();
    }
  }

  still(scenario: Scenario, only?: Box, biome = this.biome): Promise<Picture> {
    return this.visit(scenario, ({ picture }) => picture(only), biome);
  }
}

/** What its enemies are like while only the light changes. */
async function through({ picture, server }: Visit, { moments, every } = DUSK): Promise<Record<Sight, Legibility>[]> {
  const seen: Record<Sight, Legibility>[] = [];
  for (let i = 0; i < moments; i++) seen.push(legibility(await picture(undefined, every), enemiesOf(server.world)));
  return seen;
}

const measures: { [P in Part]: (studio: Studio) => Promise<Results[P]> } = {
  async legibility(studio) {
    const of = (scenario: Scenario) =>
      studio.visit(scenario, async ({ picture, server }) => legibility(await picture(), enemiesOf(server.world)));
    const night = SCENARIOS['noche-48'];
    return {
      night: await of(night),
      last: await of(asLast(night)),
      fight: await of(SCENARIOS['pelea-48']),
      onions: await of(PEELED),
      dusk: await studio.visit(NIGHTFALL, (visit) => through(visit)),
    };
  },

  wasps: (studio) => studio.visit(WASPS, (visit) => through(visit, HALF_DUSK)),

  dawn: (studio) =>
    studio.visit(DAYBREAK, async (visit) => {
      await visit.picture(undefined, DAWN.waits);
      const rises = await through(visit, DAWN);
      await visit.picture(undefined, DAWN.settles);
      return { rises, day: await through(visit, { moments: 5, every: 500 }) };
    }),

  async warning(studio) {
    const of = async (scenario: Scenario) =>
      edgeContrast(await studio.still(scenario), PUMPKIN.x, PUMPKIN.y, SLAM_RADIUS);
    const [day, night, last] = await Promise.all([warningAt(false), warningAt(true), asLast(warningAt(true))].map(of));
    return { day, night, last };
  },

  async turning(studio) {
    const worst = (scenario: Scenario) =>
      studio.visit(scenario, async ({ picture }) => {
        const least = { normal: Infinity, protanopia: Infinity, deuteranopia: Infinity, tritanopia: Infinity };
        for (let i = 0; i < CROSSES.moments; i++) {
          const now = edgeContrast(await picture(undefined, CROSSES.every), PUMPKIN.x, PUMPKIN.y, SLAM_RADIUS);
          for (const sight of SIGHT_NAMES) least[sight] = Math.min(least[sight], now[sight]);
        }
        return least;
      });
    const [falls, rises] = await Promise.all([turningAt(true), turningAt(false)].map(worst));
    return { falls, rises };
  },

  async lava(studio) {
    const { Swell, Lava, Tears, WaterTears } = Shot;
    const over = (cloud: Cloud): Scenario[] => [lavaAt(null, cloud), lavaAt(Swell, cloud)];
    const [bare, warns, pool, wet, both, soaked, under] = await Promise.all(
      [lavaAt(null), lavaAt(Swell), lavaAt(Lava), ...over(Tears), ...over(WaterTears)].map((scenario) =>
        studio.still(scenario, undefined, Biome.Volcano),
      ),
    );
    return {
      warns: stands(warns, bare, POOL, [0.9, 0.99]),
      pool: stands(pool, bare, POOL, [0, 0.85]),
      mist: stands(both, wet, POOL, [0.9, 0.99]),
      soak: stands(under, soaked, POOL, [0.9, 0.99]),
    };
  },

  async ice(studio) {
    /** With the tears alone, and with the line under them. */
    const over = (cloud: Cloud): Scenario[] => {
      const wept = (w: World): void => (weep(w, RIME, cloud), breath(w, ASIDE_OF));
      return [iceAt(true, wept), iceAt(true, (w) => (breath(w), wept(w)))];
    };
    const scenes = [
      iceAt(true),
      iceAt(true, (w) => breath(w)),
      iceAt(true, hunger),
      iceAt(false),
      iceAt(false, hunger),
    ];
    const [dark, warns, night, light, day, wet, both, soaked, under] = await Promise.all(
      [...scenes, ...over(Shot.Tears), ...over(Shot.WaterTears)].map((scenario) =>
        studio.still(scenario, undefined, Biome.Ice),
      ),
    );
    const body = [0, 1] as const;
    return {
      warns: stands(warns, dark, RIME, [0.9, 0.99]),
      mist: stands(both, wet, RIME, [0.9, 0.99]),
      soak: stands(under, soaked, RIME, [0.9, 0.99]),
      night: stands(night, dark, TRUNK, body),
      day: stands(day, light, TRUNK, body),
    };
  },

  async lane(studio) {
    const of = (biome: BiomeId) =>
      studio.visit(
        laneAt(biome),
        async ({ picture, server }) => {
          const bare = await picture();
          tellHerWay(server.world);
          return stands(await picture(undefined, TOLD), bare, SIDE, [0, 1]);
        },
        biome,
      );
    const [forest, volcano] = await Promise.all([of(Biome.Forest), of(Biome.Volcano)]);
    return { forest, volcano };
  },

  async players(studio) {
    const [picture, bare] = await Promise.all([POSTS, ASIDE].map((posts) => studio.still(postedAt(posts))));
    const each = POSTS.map(({ x, y }) => outline(picture, bare, x, y - 5));
    return Object.fromEntries(
      SIGHT_NAMES.map((sight) => [sight, Math.min(...each.map((seen) => seen[sight]))]),
    ) as Results['players'];
  },

  async sight(studio) {
    const of = (biome: BiomeId) => studio.visit(postedAt([AIMS_FROM]), aimedAt, biome);
    const [forest, volcano, ice] = await Promise.all([Biome.Forest, Biome.Volcano, Biome.Ice].map(of));
    return { forest, volcano, ice };
  },

  async shimmer(studio) {
    const film = (step: Parameters<Session['play']>[0]) =>
      studio.visit(EMPTY_NIGHT, async ({ session, picture }) => {
        // What flies over the floor is not the floor: as the enemies, it is not there. The light it gives is.
        await session.evaluate(() => {
          const { air } = window.__ce!.view.layers;
          if (air) air.visible = false;
        });
        await session.play(step);
        const frames: Picture[] = [];
        for (let i = 0; i < FILM_FRAMES; i++) frames.push(await picture(FLOOR));
        return shimmer(frames, FLOOR);
      });
    const [camera, walking] = await Promise.all([
      // The camera looks towards where the player aims.
      film({ do: 'aim', x: -300, y: 0 }),
      film({ do: 'move', to: 'd', ms: null }),
    ]);
    return { camera, walking };
  },

  // It needs no picture: neither the night nor the floor changes any of them.
  wick: () => Promise.resolve(ringApart()),

  async lit(studio) {
    const [day, alone, together, last] = await Promise.all(
      [TEAM_BY_DAY, ALONE, SCENARIOS.juntos, asLast(SCENARIOS.juntos)].map((scenario) =>
        studio.still(scenario, AROUND),
      ),
    );
    const share = (night: Picture): number => litShare(night, day, AROUND);
    return { alone: share(alone), together: share(together), last: share(last) };
  },
};

export async function luz<P extends Part>(
  parts: readonly P[],
  { work = join(ROOT, '.verify/luz'), spoil, size = SIZE, biome, ...shared }: Lab = {},
): Promise<Pick<Results, P | 'renderer'>> {
  const own = join(work, 'cliente');
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });
  let opened: OpenBrowser | undefined;
  try {
    if (!shared.dist) await buildClient(own);
    else if (spoil) cpSync(shared.dist, own, { recursive: true });
    spoil?.(own);
    const gpu = process.env.CI ? SOFTWARE_GPU : undefined;
    opened = await (shared.open?.() ?? openBrowser({ browser: 'chrome', size }, join(work, 'perfil'), gpu));
    const studio = new Studio(opened, shared.dist && !spoil ? shared.dist : own, work, size, biome);
    const results: Partial<Results> = {};
    for (const part of parts) Object.assign(results, { [part]: await measures[part](studio) });
    results.renderer = studio.renderer;
    // Every part that was asked for is there.
    return results as Pick<Results, P | 'renderer'>;
  } finally {
    await opened?.close().catch(() => {});
    rmSync(work, { recursive: true, force: true, maxRetries: 3 });
  }
}
