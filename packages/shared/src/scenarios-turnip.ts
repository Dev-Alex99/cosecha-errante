import { LANTERNS, PLOTS, Stage, sec } from './config.ts';
import { CROPS, Crop, EnemyKind } from './content/index.ts';
import { fallNight, place, queenOn, type Scenario } from './scenario-parts.ts';
import type { World } from './world.ts';

const { Tick, Wasp, Locust, Turnip } = EnemyKind;

/** They carry turnips in the place of pumpkins, and there is nobody yet. */
function carryTurnips(w: World): void {
  w.setSeeds([Crop.Corn, Crop.Chili, Crop.Turnip]);
  w.start();
  w.enemies = [];
  holdTurnips(w);
}
function holdTurnips(w: World): void {
  for (const crop of w.seeds) w.stock[crop] = 3;
  for (const p of w.players.values()) p.crop = Crop.Turnip;
}

/** Those of `SCENARIOS` about the turnip: its plant, its decoy, what wakes up and the beast that eats it. */
export const OF_TURNIP = {
  /** A bed of turnips of each age, by day, and the last ones restless. */
  nabos: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      carryTurnips(w);
      const { Dry, Growing, Ripe, Restless } = Stage;
      const ages: readonly (readonly [number, number])[] = [
        [Dry, 0],
        [Growing, sec(2)],
        [Growing, CROPS[Crop.Turnip].grow * 0.8],
        [Ripe, 0],
        [Ripe, sec(4)],
        [Restless, sec(1)],
      ];
      ages.forEach(([stage, t], i) =>
        Object.assign(w.plots[i], { stage, crop: Crop.Turnip, t, patience: 1, compost: false, frozen: false }),
      );
      place(w, 0, PLOTS[1].x, 0);
    },
  },

  /** Nine parasites go for the heart by night, and whoever plays can throw a turnip behind them. */
  senuelo: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      carryTurnips(w);
      fallNight(w, 1, sec(20));
      w.enemies = [];
      place(w, 0, -10, 40);
      for (let i = 0; i < 9; i++)
        w.spawnEnemy([Tick, Locust, Wasp][i % 3], 84 + (i % 3) * 17, -18 + Math.floor(i / 3) * 18, true);
    },
  },

  /** The Queen goes for the farm, and there is somebody close enough to throw her a turnip. */
  'senuelo-reina': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.setSeeds([Crop.Corn, Crop.Chili, Crop.Turnip]);
      w.start();
      queenOn(w, -90, -60);
      holdTurnips(w);
      place(w, 0, 20, 10);
    },
  },

  /** An awakened turnip goes for whoever plays, by night and next to a lantern. */
  'nabo-despierto': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      carryTurnips(w);
      fallNight(w, 1, sec(20));
      w.enemies = [];
      const [{ x, y }] = LANTERNS;
      place(w, 0, x + 6, y + 44);
      w.spawnEnemy(Turnip, x + 104, y + 40, true);
    },
  },

  /** By night, with a turnip in the hand next to the mouth of the beast and four ticks about to bite its heart. */
  'nabo-boca': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      carryTurnips(w);
      fallNight(w, 1, sec(20));
      w.enemies = [];
      w.food = 40;
      place(w, 0, 244, 14);
      for (const [x, y] of [
        [-75, -30],
        [-80, 34],
        [70, -52],
        [62, 58],
      ])
        w.spawnEnemy(Tick, x, y, true);
    },
  },
} satisfies Record<string, Scenario>;
