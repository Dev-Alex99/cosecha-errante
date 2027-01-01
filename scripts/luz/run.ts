import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Biome, ENEMIES, SLAM_RADIUS, Shot, type BiomeId, type World } from '../../packages/shared/src/index.ts';
import { SCENARIOS, type Scenario } from '../../packages/shared/src/scenarios.ts';
import { SOFTWARE_GPU, openBrowser, type OpenBrowser } from '../ver/browser.ts';
import type { Options } from '../ver/options.ts';
import { buildClient } from '../ver/run.ts';
import { ScenarioServer } from '../ver/server.ts';
import { Session } from '../ver/session.ts';
import { SIGHT_NAMES, type Sight } from './color.ts';
import {
  edgeContrast,
  apart,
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
import {
  ALONE,
  ASIDE,
  ASIDE_OF,
  asLast,
  breath,
  EMPTY_NIGHT,
  hunger,
  iceAt,
  laneAt,
  lavaAt,
  NIGHTFALL,
  PEELED,
  POOL,
  postedAt,
  POSTS,
  PUMPKIN,
  RIME,
  ROOTS,
  SIDE,
  TEAM_BY_DAY,
  tellHerWay,
  TOLD,
  TRUNK,
  warningAt,
  weep,
} from './scenes.ts';

const ROOT = resolve(import.meta.dirname, '../..');
/** At this size a unit of the world takes two whole pixels, and the screen shows 640x360 of them. */
const SIZE = { width: 1280, height: 720 };
const FRAME_MS = 33;

/** Inside the shell. The player walks through it, but takes little of it. */
const FLOOR: Box = { x: -150, y: -90, width: 350, height: 200 };
const FILM_FRAMES = 20;
/** Dusk lasts three seconds. */
export const DUSK = { moments: 12, every: 250 };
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
    /** Awakened turnips: those that walk, one that swims under the ground and one that is dizzy. */
    turnips: Record<Sight, Legibility>;
    /** The colour of one of them against that of the parasite that looks most like it. */
    unlike: Record<Sight, number>;
    dusk: Record<Sight, Legibility>[];
  };
  /** Of the ring of a warning against the floor. */
  warning: { day: Record<Sight, number>; night: Record<Sight, number>; last: Record<Sight, number> };
  /**
   * Against the floor of the volcano: the line of the lava that is about to come up, and the pool. `mist`: that line with
   * the tears of an onion over it, against the tears alone.
   */
  lava: { warns: Record<Sight, number>; pool: Record<Sight, number>; mist: Record<Sight, number> };
  /** Against the floor of the lands of ice: the line of what is about to freeze, also with tears over it, and the White Hunger, also with the light of day. */
  ice: {
    warns: Record<Sight, number>;
    mist: Record<Sight, number>;
    night: Record<Sight, number>;
    day: Record<Sight, number>;
  };
  /** Against the floor of the last night, in the forest and in the volcano: the sides of the way that the Queen will run. */
  lane: { forest: Record<Sight, number>; volcano: Record<Sight, number> };
  /** Of the outline of each player against the floor by day: the one that is hardest to see. */
  players: Record<Sight, number>;
  /** Percentage of the floor that flickers when the camera moves alone and when the player walks. */
  shimmer: { camera: number; walking: number };
  /** Percentage of the floor around the team that looks as by day: for one player, for the four, and for them the last night. */
  lit: { alone: number; together: number; last: number };
}
export type Part = Exclude<keyof Results, 'renderer'>;
export const PARTS: readonly Part[] = ['legibility', 'warning', 'lava', 'ice', 'lane', 'players', 'shimmer', 'lit'];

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

const enemiesOf = (w: World): Body[] =>
  w.enemies.map(({ kind, x, y }) => ({ x, y, radius: ENEMIES[kind].radius, lift: ENEMIES[kind].flies ? 13 : 0 }));

interface Visit {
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

const measures: { [P in Part]: (studio: Studio) => Promise<Results[P]> } = {
  async legibility(studio) {
    const of = (scenario: Scenario) =>
      studio.visit(scenario, async ({ picture, server }) => legibility(await picture(), enemiesOf(server.world)));
    const dusk = await studio.visit(NIGHTFALL, async ({ picture, server }) => {
      const moments: Record<Sight, Legibility>[] = [];
      for (let i = 0; i < DUSK.moments; i++)
        moments.push(legibility(await picture(undefined, DUSK.every), enemiesOf(server.world)));
      return moments;
    });
    const night = SCENARIOS['noche-48'];
    const [turnips, unlike] = await studio.visit(ROOTS, async ({ picture, server }) => {
      const seen = await picture(),
        bodies = enemiesOf(server.world);
      return [legibility(seen, bodies.slice(0, 3)), apart(seen, bodies[0], bodies.slice(3))] as const;
    });
    return {
      night: await of(night),
      last: await of(asLast(night)),
      fight: await of(SCENARIOS['pelea-48']),
      onions: await of(PEELED),
      turnips,
      unlike,
      dusk,
    };
  },

  async warning(studio) {
    const of = async (scenario: Scenario) =>
      edgeContrast(await studio.still(scenario), PUMPKIN.x, PUMPKIN.y, SLAM_RADIUS);
    const [day, night, last] = await Promise.all([warningAt(false), warningAt(true), asLast(warningAt(true))].map(of));
    return { day, night, last };
  },

  async lava(studio) {
    const [bare, warns, pool, wet, both] = await Promise.all(
      [lavaAt(null), lavaAt(Shot.Swell), lavaAt(Shot.Lava), lavaAt(null, true), lavaAt(Shot.Swell, true)].map(
        (scenario) => studio.still(scenario, undefined, Biome.Volcano),
      ),
    );
    return {
      warns: stands(warns, bare, POOL, [0.9, 0.99]),
      pool: stands(pool, bare, POOL, [0, 0.85]),
      mist: stands(both, wet, POOL, [0.9, 0.99]),
    };
  },

  async ice(studio) {
    const wept = (w: World): void => (weep(w, RIME), breath(w, ASIDE_OF));
    const both = (w: World): void => (breath(w), wept(w));
    const scenes = [
      iceAt(true),
      iceAt(true, (w) => breath(w)),
      iceAt(true, hunger),
      iceAt(false),
      iceAt(false, hunger),
    ];
    const [dark, warns, night, light, day, wet, under] = await Promise.all(
      [...scenes, iceAt(true, wept), iceAt(true, both)].map((scenario) => studio.still(scenario, undefined, Biome.Ice)),
    );
    const body = [0, 1] as const;
    return {
      warns: stands(warns, dark, RIME, [0.9, 0.99]),
      mist: stands(under, wet, RIME, [0.9, 0.99]),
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
