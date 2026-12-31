import { LANTERNS, PLOTS, Stage, sec } from './config.ts';
import { Biome, Crop, EnemyKind, type StateOf } from './content/index.ts';
import { HUNGER } from './content/minds/white-hunger.ts';
import { freezeStore } from './content/minds/hunger-ice.ts';
import { atThePass, place, plantFor, type Scenario } from './scenario-parts.ts';
import { Leg, type Enemy } from './entities.ts';
import type { World } from './world.ts';

type Doing = StateOf<typeof EnemyKind.WhiteHunger>;

/** The last night of the lands of ice some seconds after the White Hunger has come up, with these parts of its life gone. */
function hungerOn(w: World, x: number, y: number, state: Doing, lost = 0): Enemy {
  w.setRoute(Biome.Ice);
  w.start();
  w.biome = Biome.Ice;
  atThePass(w);
  Object.assign(w, { leg: Leg.LastNight, night: true, clock: sec(5) });
  const hunger = w.spawnEnemy(EnemyKind.WhiteHunger, x, y)!;
  const left = lost > 0 ? HUNGER.steps[lost - 1] : 1;
  return Object.assign(hunger, { state, brood: lost, hp: hunger.maxHp * left, dx: sec(4) });
}
const grown = (w: World, stage: number, ...plots: number[]): void => {
  for (const i of plots) Object.assign(w.plots[i], { stage, crop: i % 3, t: 0 });
};

/** Those of the boss of the ice. They are used by their name in `SCENARIOS`, as all the others. */
export const HUNGER_SCENARIOS = {
  /** It breathes in, the ground of a bed whitens, and the bed freezes with plants of every size. */
  hambre: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      hungerOn(w, -30, 70, 'walk').dx = sec(0.5);
      grown(w, Stage.Ripe, 6, 8);
      grown(w, Stage.Restless, 7);
      grown(w, Stage.Growing, 0, 1, 2);
      place(w, 0, 50, 112);
    },
  },

  /** Somebody stays too near: it rises over its back hooves and lets all of its weight fall. */
  'hambre-golpe': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      hungerOn(w, -30, 70, 'walk').dx = sec(20);
      place(w, 0, 12, 90);
    },
  },

  /** Two beds are already under the ice, one with something in every stage, and somebody is next to it. */
  'hambre-hielo': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      hungerOn(w, 60, -10, 'walk').dx = sec(20);
      grown(w, Stage.Ripe, 0, 6);
      grown(w, Stage.Restless, 1);
      grown(w, Stage.Growing, 2, 7);
      for (const i of [0, 1, 2, 6, 7, 8]) w.plots[i].frozen = true;
      place(w, 0, PLOTS[7].x + 34, PLOTS[7].y - 6);
    },
  },

  /** It is in the snow, and comes for somebody who is far from any lantern. */
  'hambre-ventisca': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      hungerOn(w, -90, 10, 'stalk', 3).dy = 1;
      place(w, 0, 90, 20);
      plantFor(w);
      place(w, 0, 90, 20);
    },
  },

  /** Somebody waits for it next to a lantern, which finds it and goes out. */
  'hambre-farol': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      hungerOn(w, -90, 0, 'stalk', 4).dy = 1;
      place(w, 0, LANTERNS[4].x + 20, LANTERNS[4].y - 10);
      w.dimmed = [6];
    },
  },

  /** Only hunger is left of it: it breathes the store in, and part of it is already under the ice. */
  'hambre-almacen': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      const hunger = hungerOn(w, 40, -40, 'starve', 6);
      hunger.dx = sec(0.5);
      grown(w, Stage.Ripe, 3, 4, 5);
      freezeStore(w);
      place(w, 0, 130, 10);
    },
  },

  /** The whole team, in the last phase, with all that they have grown in danger. */
  'hambre-4': {
    seed: 7,
    players: 4,
    setUp: (w) => {
      const hunger = hungerOn(w, -30, -50, 'starve', 6);
      plantFor(w);
      hunger.dx = sec(1);
    },
  },

  /** A stone more and it falls: what is under the ice comes out, and the lanterns are lit again. */
  'hambre-cae': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      hungerOn(w, 80, -20, 'starve', 8).hp = 1;
      w.stock[Crop.Corn] = 5;
      freezeStore(w);
      w.dimmed = [3, 4];
      for (const i of [3, 4, 5]) w.plots[i].frozen = true;
      place(w, 0, 0, 20);
    },
  },
} as const satisfies Record<string, Scenario>;
