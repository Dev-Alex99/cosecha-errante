import { BED_PLOTS, Stage, sec } from './config.ts';
import { CROPS, Crop, EnemyKind } from './content/index.ts';
import { fallNight, place, type Scenario } from './scenario-parts.ts';
import { END_SCENARIOS } from './scenarios-end.ts';
import { INN_SCENARIOS } from './scenarios-inn.ts';
import { REBUILT } from './scenarios-village.ts';
import { emptyPlot } from './systems/plots.ts';
import type { World } from './world.ts';

/** The same plant of corn, two seconds before it wakes up, with others around that still have time. */
function lastMoment(w: World): void {
  w.start();
  // The day brings a nest.
  w.enemies = [];
  w.stock.fill(0);
  for (const [plot, crop, stage, left] of [
    [7, Crop.Corn, Stage.Restless, 2],
    [10, Crop.Chili, Stage.Ripe, 9],
    [1, Crop.Pumpkin, Stage.Ripe, 9],
  ] as const) {
    const whole = stage === Stage.Ripe ? CROPS[crop].ripe : CROPS[crop].restless;
    w.plots[plot] = { ...emptyPlot(), stage, crop, t: whole - sec(left) };
  }
}

/** What `pnpm trailer` needs and no other scenario shows clearly. They are used by their name in `SCENARIOS`. */
export const TRAILER_SCENARIOS = {
  /**
   * At night, whoever has chilies and pumpkins, with two groups that come from the right, apart from each other: one that
   * will be at hand for the flames, and behind it one for the bomb.
   */
  'dos-grupos': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      fallNight(w, 2, sec(10));
      w.stock.fill(0);
      w.stock[Crop.Chili] = 3;
      w.stock[Crop.Pumpkin] = 2;
      place(w, 0, -10, 46);
      for (const [x, y] of [
        [72, 26],
        [84, 40],
        [70, 54],
        [86, 62],
        [172, 24],
        [186, 36],
        [170, 46],
        [188, 54],
        [176, 66],
        [200, 44],
      ] as const)
        w.spawnEnemy(EnemyKind.Tick, x, y);
    },
  },

  /** By day, a step away from a plant that is about to wake up. */
  'ultimo-momento': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      lastMoment(w);
      place(w, 0, -84, 100);
    },
  },

  /** That one, at night and with whoever could pull it out too far away. */
  'demasiado-tarde': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      lastMoment(w);
      fallNight(w, 2, sec(1));
      place(w, 0, 30, 104);
    },
  },

  /** As `canto`, with nothing planted but what hears the song: the others would call from out of the picture. */
  nana: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      INN_SCENARIOS.canto.setUp(w);
      for (const plot of w.plots.slice(BED_PLOTS)) Object.assign(plot, { stage: Stage.Empty, t: 0 });
    },
  },

  /** As `final-4`, with all that can be raised in the village already there. */
  'llegada-al-valle': {
    seed: 7,
    players: 4,
    setUp: (w) => {
      END_SCENARIOS['final-4'].setUp(w);
      w.village = REBUILT;
    },
  },
} satisfies Record<string, Scenario>;
