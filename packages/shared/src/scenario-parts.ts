import { ARENA_RX, ARENA_RY, BARN, BEAST, STRETCHES, Stage, sec } from './config.ts';
import { CROPS, Crop, ENEMIES, EnemyKind } from './content/index.ts';
import { Leg, type Enemy } from './entities.ts';
import { openPlots } from './systems/plots.ts';
import { World } from './world.ts';

// What several scenarios share. As them, it is not exported by index.ts.

const { Tick, Wasp, Locust, Corn, Chili, Pumpkin } = EnemyKind;
/** In more or less the proportions of a real night. */
export const HORDE: readonly EnemyKind[] = [Tick, Wasp, Tick, Locust, Corn, Tick, Wasp, Chili, Locust, Pumpkin];
/** All that comes at night: nests are of the day. */
export const COMERS = Object.values(EnemyKind).filter((kind) => ENEMIES[kind].family !== 'nest');
/** An awakened turnip in the place of a tick: with one more in the round, all the others would stand somewhere else. */
const ROUND = HORDE.map((kind, i) => (i === HORDE.lastIndexOf(Tick) ? EnemyKind.Turnip : kind));
/** Those of any night. */
export const EVERY_KIND = [
  ...ROUND,
  ...COMERS.filter((kind) => !ROUND.includes(kind) && ENEMIES[kind].family !== 'boss'),
];

export function place(w: World, id: number, x: number, y: number): void {
  const m = w.players.get(id)!.mover;
  m.x = x;
  m.y = y;
}

/** With the beds of that team already there: otherwise they open in the first tick, and that is what is seen. */
export function startWithBeds(w: World): void {
  w.start();
  openPlots(w);
}

/** One bed per stage and one of its plots per crop, so that a single picture shows every plant. */
export function plantAll(w: World, restless = true): void {
  const rows: { stage: number; age: number }[] = [
    { stage: Stage.Dry, age: 0 },
    { stage: Stage.Growing, age: 0.7 },
    { stage: Stage.Ripe, age: 0.3 },
    { stage: Stage.Restless, age: 0.5 },
  ];
  // Without the ones that are about to wake up there is something else to look at.
  if (!restless) rows.length = 3;
  rows.forEach(({ stage, age }, row) => {
    w.seeds.forEach((crop, i) => {
      const def = CROPS[crop];
      const total = stage === Stage.Growing ? def.grow : stage === Stage.Ripe ? def.ripe : def.restless;
      const plot = row * w.seeds.length + i;
      // With more crops than fit, scenarios.test.ts asks for another way to show them.
      if (plot < w.plots.length)
        w.plots[plot] = { stage, crop, t: Math.round(total * age), patience: 1, compost: false, frozen: false };
    });
  });
}

export function ripenAll(w: World): void {
  w.plots.forEach((plot, i) =>
    Object.assign(plot, {
      stage: Stage.Ripe,
      crop: w.seeds[i % w.seeds.length],
      t: 0,
      patience: 1,
      compost: false,
      frozen: false,
    }),
  );
}

export function fillStore(w: World): void {
  w.stock[Crop.Corn] = 5;
  w.stock[Crop.Chili] = 3;
  w.stock[Crop.Pumpkin] = BARN - 8;
}

/** The nests have already let out all they had. */
export function fallNight(w: World, day: number, elapsed: number): void {
  w.enemies = [];
  w.day = day;
  w.night = true;
  w.clock = elapsed;
}

/** The beast has already been there for a while: nothing is left of the day before. */
export function atThePass(w: World, day = 3): void {
  Object.assign(w, { leg: Leg.Pass, distance: BEAST.journey, day, enemies: [], food: 70 });
  fillStore(w);
}
/** The last part of the journey: what is won there is the game. */
export function lastStretch(w: World): void {
  w.stretch = STRETCHES - 1;
}
/** The last night, some seconds after the Queen has come up there. */
export function queenOn(w: World, x: number, y: number): Enemy {
  atThePass(w);
  Object.assign(w, { leg: Leg.LastNight, night: true, clock: sec(5) });
  const queen = w.spawnEnemy(EnemyKind.NestQueen, x, y)!;
  queen.state = 'walk';
  return queen;
}
/** A team that has been farming until now: each one next to a bed. */
export function plantFor(w: World): void {
  plantAll(w, false);
  [...w.players.keys()].forEach((id) => place(w, id, [90, -90, 110, -60][id], [40, -36, -44, 50][id]));
}

/** Spreads enemies over the shell between two fractions of its size, without two in the same place. */
export function surround(w: World, count: number, from: number, to: number, kinds: readonly EnemyKind[]): void {
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const r = Math.sqrt(from ** 2 + (to ** 2 - from ** 2) * ((i + 0.5) / count));
    w.spawnEnemy(kinds[i % kinds.length], Math.cos(i * golden) * ARENA_RX * r, Math.sin(i * golden) * ARENA_RY * r);
  }
}

export interface Scenario {
  readonly seed: number;
  readonly players: number;
  readonly setUp: (w: World) => void;
}

export function buildWorld({ seed, players, setUp }: Scenario): World {
  const w = new World(seed);
  for (let id = 0; id < players; id++) w.addPlayer(id);
  setUp(w);
  return w;
}
