import { ARENA_RX, ARENA_RY, BARN, BEAST, Stage } from './config.ts';
import { CROPS, Crop, EnemyKind } from './content/index.ts';
import { Leg } from './entities.ts';
import { openPlots } from './systems/plots.ts';
import { World } from './world.ts';

// What several scenarios share. As them, it is not exported by index.ts.

/** It always gives the same world: it has a fixed seed and players with ids from 0. */
export interface Scenario {
  readonly seed: number;
  readonly players: number;
  readonly setUp: (w: World) => void;
}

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
    for (const crop of Object.values(Crop)) {
      const def = CROPS[crop];
      const total = stage === Stage.Growing ? def.grow : stage === Stage.Ripe ? def.ripe : def.restless;
      const plot = row * CROPS.length + crop;
      // With more crops than fit, scenarios.test.ts asks for another way to show them.
      if (plot < w.plots.length)
        w.plots[plot] = { stage, crop, t: Math.round(total * age), patience: 1, compost: false };
    }
  });
}

export function ripenAll(w: World): void {
  w.plots.forEach((plot, i) =>
    Object.assign(plot, { stage: Stage.Ripe, crop: i % CROPS.length, t: 0, patience: 1, compost: false }),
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
export function atThePass(w: World, day = 4): void {
  Object.assign(w, { leg: Leg.Pass, distance: BEAST.journey, day, enemies: [], food: 70 });
  fillStore(w);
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
