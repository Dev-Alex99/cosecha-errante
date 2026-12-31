import { LANTERNS, PLOTS, Stage, sec } from './config.ts';
import { CROPS, Crop, EnemyKind, TEARS, type CropKind } from './content/index.ts';
import { fallNight, place, type Scenario } from './scenario-parts.ts';
import { emberOn } from './scenarios-ember.ts';
import { inOrder } from './seeds.ts';
import { openPlots } from './systems/plots.ts';
import type { World } from './world.ts';

const { Tick, Wasp, Locust, Onion } = EnemyKind;

/** They carry onions in the place of pumpkins, or of chilli, and there is nobody yet. */
function carryOnions(w: World, instead: CropKind = Crop.Pumpkin): void {
  w.setSeeds(inOrder([Crop.Corn, instead === Crop.Pumpkin ? Crop.Chili : Crop.Pumpkin, Crop.Onion]));
  w.start();
  w.enemies = [];
  holdOnions(w);
}
function holdOnions(w: World): void {
  for (const crop of w.seeds) w.stock[crop] = 3;
  for (const { id } of w.players.values()) w.players.get(id)!.crop = Crop.Onion;
}
function plant(w: World, i: number, stage: number, t = 0): void {
  Object.assign(w.plots[i], { stage, crop: Crop.Onion, t, patience: 1, compost: false, frozen: false });
}

/** Those of `SCENARIOS` about the onion: its plant, its tears, what wakes up and the beast that eats it. */
export const OF_ONION = {
  /** A bed of onions of each age, by day, and the last ones restless. */
  cebollas: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      carryOnions(w);
      const { Dry, Growing, Ripe, Restless } = Stage;
      const { grow } = CROPS[Crop.Onion];
      const ages: readonly (readonly [number, number])[] = [
        [Dry, 0],
        [Growing, sec(2)],
        [Growing, grow * 0.8],
        [Ripe, 0],
        [Ripe, sec(4)],
        [Restless, sec(1)],
      ];
      ages.forEach(([stage, t], i) => plant(w, i, stage, t));
      place(w, 0, PLOTS[1].x, 0);
    },
  },

  /** Nine parasites go for the heart by night, close together, and whoever plays can throw an onion at them. */
  llanto: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      carryOnions(w);
      fallNight(w, 1, sec(20));
      w.enemies = [];
      place(w, 0, -30, 40);
      for (let i = 0; i < 9; i++)
        w.spawnEnemy([Tick, Locust, Wasp][i % 3], 104 + (i % 3) * 17, -18 + Math.floor(i / 3) * 18, true);
    },
  },

  /** The Rescoldo comes, and has already cried so much that it soon has no tears left. */
  'llanto-jefe': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.setSeeds(inOrder([Crop.Corn, Crop.Chili, Crop.Onion]));
      emberOn(w, -130, -40, 'walk').wept = TEARS.tires - sec(1.6);
      holdOnions(w);
      place(w, 0, -30, 20);
    },
  },

  /** An awakened onion goes for whoever plays, by night and next to a lantern. They have corn to peel it, and pumpkins. */
  'cebolla-despierta': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      carryOnions(w, Crop.Chili);
      fallNight(w, 1, sec(20));
      w.enemies = [];
      const [{ x, y }] = LANTERNS;
      place(w, 0, x + 6, y + 44);
      w.spawnEnemy(Onion, x + 78, y + 40, true);
    },
  },

  /** By day, with half of the farm dry and the other half growing, and an onion in the hand next to the mouth of the beast. */
  'cebolla-boca': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      carryOnions(w);
      openPlots(w);
      w.plots.forEach((_, i) => plant(w, i, i % 3 === 0 ? Stage.Growing : Stage.Dry, i % 3 === 0 ? sec(6) : 0));
      w.food = 40;
      place(w, 0, 244, 14);
    },
  },
} satisfies Record<string, Scenario>;
