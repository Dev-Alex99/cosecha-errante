import { NIGHT_TICKS, PLOTS, Stage, sec } from './config.ts';
import { Biome, Crop, EnemyKind, type StateOf } from './content/index.ts';
import { EMBER } from './content/minds/ember-colossus.ts';
import { callLava } from './content/minds/ember-lava.ts';
import { atThePass, lastStretch, place, plantFor, type Scenario } from './scenario-parts.ts';
import { Leg, type Enemy } from './entities.ts';
import type { World } from './world.ts';

type Doing = StateOf<typeof EnemyKind.EmberColossus>;

/**
 * The last night of the volcano some seconds after the Rescoldo has come up, with these parts of its life already gone.
 * It is as strong as with that team at the end of the second stretch.
 */
export function emberOn(w: World, x: number, y: number, state: Doing, lost = 0): Enemy {
  w.setRoute(Biome.Volcano);
  w.start();
  atThePass(w);
  Object.assign(w, { leg: Leg.LastNight, night: true, clock: sec(5) });
  const ember = w.spawnEnemy(EnemyKind.EmberColossus, x, y)!;
  const left = lost > 0 ? EMBER.steps[lost - 1] : 1;
  return Object.assign(ember, { state, brood: lost, hp: ember.maxHp * left, dx: sec(4) });
}
const ripe = (w: World, ...plots: number[]): void => {
  for (const i of plots)
    Object.assign(w.plots[i], { stage: Stage.Ripe, crop: i % 3, t: 0, patience: 1, compost: false, frozen: false });
};

/** Those of the boss of the volcano. They are used by their name in `SCENARIOS`, as all the others. */
export const EMBER_SCENARIOS = {
  /** It comes for the heart with its crust cold, and there is chilli and pumpkin in the store. */
  rescoldo: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      emberOn(w, -110, -40, 'walk');
      place(w, 0, -40, -10);
    },
  },

  /** In front of somebody, with the crust cold: chilli and then a pumpkin tear a plate off. */
  'rescoldo-placa': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      emberOn(w, 60, -10, 'walk');
      place(w, 0, -10, 10);
    },
  },

  /** Its crust is gone: it calls the lava under a bed with plants of every size, and then under others. */
  'rescoldo-lava': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      const ember = emberOn(w, PLOTS[1].x, PLOTS[1].y - EMBER.behind, 'flow', 3);
      ember.dx = sec(0.5);
      ripe(w, 0, 1);
      Object.assign(w.plots[2], {
        stage: Stage.Dry,
        crop: Crop.Corn,
        t: 0,
        patience: 1,
        compost: false,
        frozen: false,
      });
      ripe(w, 6, 7);
      place(w, 0, PLOTS[1].x + 80, PLOTS[1].y + 40);
    },
  },

  /** With its heart in the open and somebody next to it: three blows in a row. An awakened plant comes for it. */
  'rescoldo-corazon': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      emberOn(w, 0, -30, 'burn', 6);
      place(w, 0, 52, -20);
      w.spawnEnemy(EnemyKind.Pumpkin, 130, 40);
    },
  },

  /** The whole team, in the second phase, with all that they have grown in danger. */
  'rescoldo-4': {
    seed: 7,
    players: 4,
    setUp: (w) => {
      const ember = emberOn(w, -30, -60, 'flow', 4);
      plantFor(w);
      ember.dx = sec(1);
    },
  },

  /** A stone more and it falls, and with it the night. */
  'rescoldo-cae': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      emberOn(w, 80, -20, 'burn', 8).hp = 1;
      place(w, 0, 0, 20);
    },
  },

  /** The same at the end of the journey, with lava about to come up: all of it goes with him, and the game is won. */
  'rescoldo-ultimo': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      emberOn(w, 80, -20, 'burn', 8).hp = 1;
      lastStretch(w);
      w.clock = NIGHT_TICKS;
      place(w, 0, 0, 20);
      ripe(w, 0);
      callLava(w, { x: PLOTS[0].x, y: PLOTS[0].y });
    },
  },
} as const satisfies Record<string, Scenario>;
