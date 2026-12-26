import {
  ARENA_RX,
  ARENA_RY,
  CROPS,
  DAY_TICKS,
  ENEMIES,
  EnemyKind,
  HEART_RADIUS,
  MAX_ENEMIES,
  PLAYER,
  Stage,
  sec,
} from './config.ts';
import { World } from './world.ts';

/**
 * Named situations, used by the tests and by `pnpm ver`. Not exported by index.ts, so that they never reach a build.
 * Each one always gives the same world: it has a fixed seed and players with ids from 0.
 */
export interface Scenario {
  readonly seed: number;
  readonly players: number;
  readonly setUp: (w: World) => void;
}

function place(w: World, id: number, x: number, y: number): void {
  const m = w.players.get(id)!.mover;
  m.x = x;
  m.y = y;
}

/** One row of plots per stage and one column per crop, so that a single picture shows every plant. The rest is empty. */
function plantAll(w: World): void {
  const rows: { stage: number; age: number }[] = [
    { stage: Stage.Dry, age: 0 },
    { stage: Stage.Growing, age: 0.2 },
    { stage: Stage.Growing, age: 0.7 },
    { stage: Stage.Ripe, age: 0.3 },
    { stage: Stage.Restless, age: 0.5 },
  ];
  rows.forEach(({ stage, age }, row) => {
    CROPS.forEach((def, crop) => {
      const total = stage === Stage.Growing ? def.grow : stage === Stage.Ripe ? def.ripe : def.restless;
      w.plots[row * CROPS.length + crop] = { stage, crop, t: Math.round(total * age) };
    });
  });
}

function fallNight(w: World, day: number, elapsed: number): void {
  w.day = day;
  w.night = true;
  w.clock = elapsed;
}

/** Spreads enemies over the shell between two fractions of its size, without two in the same place. */
function surround(w: World, count: number, from: number, to: number, kinds: readonly number[]): void {
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const r = Math.sqrt(from ** 2 + (to ** 2 - from ** 2) * ((i + 0.5) / count));
    w.spawnEnemy(kinds[i % kinds.length], Math.cos(i * golden) * ARENA_RX * r, Math.sin(i * golden) * ARENA_RY * r);
  }
}

const { Tick, Wasp, Locust, Corn, Chili, Pumpkin } = EnemyKind;

export const SCENARIOS = {
  /** A new game, still in the lobby: whoever uses it goes through the real start. */
  humo: { seed: 7, players: 1, setUp: () => {} },

  /** By day, with every crop in every stage and a full store. The restless plants wake up in a few seconds. */
  granja: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      w.clock = sec(20);
      w.stock = [12, 8, 5];
      plantAll(w);
    },
  },

  /** The worst case for performance and legibility: a night with as many enemies as the game allows, of every kind. */
  'noche-48': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      fallNight(w, 2, sec(20));
      w.beastHp = 212;
      w.stock = [12, 8, 5];
      plantAll(w);
      surround(w, MAX_ENEMIES, 0.4, 1, [Tick, Wasp, Tick, Locust, Corn, Tick, Wasp, Chili, Locust, Pumpkin]);
    },
  },

  /** SPIKE: a full team in the thick of it, with every plot ripe. Denser than noche-48, which spreads the enemies. */
  'pelea-48': {
    seed: 7,
    players: 4,
    setUp: (w) => {
      w.start();
      fallNight(w, 2, sec(5));
      w.stock = [60, 40, 30];
      w.plots.forEach((_, i) => (w.plots[i] = { stage: Stage.Ripe, crop: i % CROPS.length, t: 0 }));
      place(w, 0, 30, 34);
      place(w, 1, -50, -30);
      place(w, 2, 60, -30);
      place(w, 3, -40, 44);
      surround(w, MAX_ENEMIES, 0.2, 0.62, [Tick, Wasp, Tick, Locust, Corn, Tick, Wasp, Chili, Locust, Pumpkin]);
    },
  },

  /** SPIKE: only the light, to look for shimmer. */
  'noche-vacia': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      fallNight(w, 2, sec(5));
      place(w, 0, 40, 60);
    },
  },

  /** SPIKE: half a second before the night. */
  anochecer: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      w.day = 2;
      w.clock = DAY_TICKS - sec(0.5);
      w.stock = [12, 8, 5];
      plantAll(w);
      surround(w, 12, 0.5, 1, [Tick, Wasp, Locust, Corn]);
    },
  },

  /** The beast falls about a second later if nobody helps. */
  derrota: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      fallNight(w, 3, sec(30));
      w.beastHp = ENEMIES[Tick].damage * 3;
      w.food = 12;
      w.distance = 150;
      w.stock = [1, 0, 0];
      // Beyond the distance at which a tick would leave the heart for the player.
      place(w, 0, 90, 60);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2,
          r = HEART_RADIUS + ENEMIES[Tick].radius + 2;
        w.spawnEnemy(Tick, Math.cos(a) * r, Math.sin(a) * r);
      }
    },
  },

  /** A full team at night, one of them down next to a teammate. */
  'cuatro-jugadores': {
    seed: 7,
    players: 4,
    setUp: (w) => {
      w.start();
      fallNight(w, 2, sec(10));
      w.stock = [12, 8, 5];
      plantAll(w);
      place(w, 0, 40, 30);
      place(w, 1, -60, -40);
      place(w, 2, 70, -50);
      place(w, 3, 62, 44);
      const fallen = w.players.get(3)!;
      fallen.hp = 0;
      fallen.downed = true;
      w.players.get(1)!.hp = PLAYER.hp / 2;
      surround(w, 14, 0.6, 1, [Tick, Tick, Wasp, Locust]);
    },
  },
} as const satisfies Record<string, Scenario>;

export type ScenarioName = keyof typeof SCENARIOS;

export function buildWorld({ seed, players, setUp }: Scenario): World {
  const w = new World(seed);
  for (let id = 0; id < players; id++) w.addPlayer(id);
  setUp(w);
  return w;
}
