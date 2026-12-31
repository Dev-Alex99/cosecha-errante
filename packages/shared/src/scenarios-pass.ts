import { BEAST, DAY_TICKS, NIGHT_TICKS, Stage, sec } from './config.ts';
import { FIRST_REIGN } from './content/index.ts';
import { Leg } from './entities.ts';
import type { World } from './world.ts';
import {
  HORDE,
  atThePass,
  fillStore,
  lastStretch,
  place,
  plantAll,
  plantFor,
  queenOn,
  startWithBeds,
  surround,
  type Scenario,
} from './scenario-parts.ts';

/** A second before the dawn that ends a stretch, with enemies on all the shell and life of the beast to get back. */
function beforeCrossing(w: World): void {
  startWithBeds(w);
  atThePass(w);
  plantFor(w);
  Object.assign(w, { leg: Leg.LastNight, night: true, clock: NIGHT_TICKS - sec(1), beastHp: BEAST.hp / 2 });
  surround(w, 16, 0.55, 0.95, HORDE);
}

/** Those of where a stretch ends. They are used by their name in `SCENARIOS`, as all the others. */
export const PASS_SCENARIOS = {
  /** By day, the last eight seconds of the way: the land changes, the beast arrives at the pass and stops. */
  llegada: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      Object.assign(w, { enemies: [], food: 70, day: 3, clock: sec(15), distance: BEAST.journey - 8 });
      fillStore(w);
      plantAll(w, false);
      place(w, 0, 200, 40);
    },
  },

  /** At the pass, two seconds before the last night falls, and all of it after that. */
  'ultima-noche': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      atThePass(w);
      plantFor(w);
      w.clock = DAY_TICKS - sec(2);
    },
  },

  /** The same with a full team. */
  'ultima-noche-4': {
    seed: 7,
    players: 4,
    setUp: (w) => {
      startWithBeds(w);
      atThePass(w);
      plantFor(w);
      w.clock = DAY_TICKS - sec(2);
    },
  },

  /**
   * The last night, with the Queen on her way to a bed where two plants are ripe, next to the player. After them there is
   * only the heart. The assaults come as always.
   */
  reina: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      queenOn(w, -150, -110);
      for (const plot of [0, 1]) Object.assign(w.plots[plot], { stage: Stage.Ripe, crop: plot, t: 0, patience: 1 });
      place(w, 0, -62, -98);
    },
  },

  /** A stone more and she hides, and comes back over another part of the edge. */
  'reina-vuelve': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      const queen = queenOn(w, -60, -50);
      Object.assign(queen, { hp: queen.maxHp * FIRST_REIGN.steps[0][0] + 1, state: 'walk' });
      place(w, 0, 0, 40);
    },
  },

  /** The night should have been over a minute ago, and she is at the heart. */
  'reina-furiosa': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      queenOn(w, -30, -40);
      Object.assign(w, { clock: NIGHT_TICKS, overtime: sec(60) });
      place(w, 0, 90, 40);
    },
  },

  /** As much as there can be on the shell: the Queen among 47 more, with a full team around her. */
  'reina-48': {
    seed: 7,
    players: 4,
    setUp: (w) => {
      startWithBeds(w);
      queenOn(w, 0, -90);
      plantAll(w, false);
      surround(w, 47, 0.3, 0.95, HORDE);
      for (const [id, x, y] of [
        [0, 80, -60],
        [1, -80, -60],
        [2, 50, -130],
        [3, -40, 10],
      ])
        place(w, id, x, y);
    },
  },

  /** She has almost no life left, and has hidden all the times she could: whoever hits her opens the pass. */
  'reina-cae': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      const queen = queenOn(w, 120, -40);
      Object.assign(queen, { hp: 2, brood: FIRST_REIGN.steps.length, state: 'run', cooldown: sec(3) });
      plantAll(w, false);
      surround(w, 10, 0.6, 0.95, HORDE);
      place(w, 0, 20, 10);
    },
  },

  /** The same once she has come back and fallen: the sun comes up over the pass and the game is won. */
  'ultimo-amanecer': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      atThePass(w);
      plantAll(w, false);
      Object.assign(w, { leg: Leg.Return, night: true, clock: NIGHT_TICKS - sec(1) });
      lastStretch(w);
      surround(w, 16, 0.55, 0.95, HORDE);
      place(w, 0, 60, 30);
    },
  },

  /** The same at the end of the first stretch: the pass opens, and beyond it there is another land. */
  etapa: { seed: 7, players: 1, setUp: beforeCrossing },
  /** With a full team. */
  'etapa-4': { seed: 7, players: 4, setUp: beforeCrossing },
} as const satisfies Record<string, Scenario>;
