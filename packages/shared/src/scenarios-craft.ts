import { MAX_ENEMIES, MOUTH, PLOTS, SAP, Stage, sec } from './config.ts';
import { Awakened, Building, CROPS, Crop, EnemyKind, Upgrade, type UpgradeId } from './content/index.ts';
import { EVERY_KIND, fallNight, fillStore, place, startWithBeds, surround, type Scenario } from './scenario-parts.ts';
import { offerUpgrade } from './systems/sap.ts';
import { RUINS, type Village } from './village.ts';
import type { World } from './world.ts';

const { Tick, Wasp, Pumpkin } = EnemyKind;
const { GoodHand, SlowFire, OakSling, HardGrain, Patience, TightCob, WickPumpkin, WildSeed, Seasoning, WaterTears } =
  Upgrade;
/** A journey that starts with the workshop on its feet. */
const FORGED: Village = { ...RUINS, works: { [Building.Workshop]: { level: 2, given: [], relic: false } } };

function atNight(w: World): void {
  w.setVillage(FORGED);
  startWithBeds(w);
  fallNight(w, 2, sec(10));
  fillStore(w);
}

function choosing(w: World, offer: UpgradeId[]): void {
  w.setVillage(FORGED);
  startWithBeds(w);
  w.enemies = [];
  fillStore(w);
  w.sap = SAP.opens[0];
  offerUpgrade(w, w.players.get(0)!);
  w.players.get(0)!.offer = offer;
  place(w, 0, 0, 80);
}

/** What the upgrades of the workshop give and take. As the rest, they are not exported by index.ts. */
export const CRAFT_SCENARIOS = {
  /** By day, with a choice open that has two of the workshop: more than any real one, to look at them. */
  'mejoras-taller': { seed: 7, players: 1, setUp: (w) => choosing(w, [Patience, SlowFire, OakSling]) },
  /** The same, with others. */
  'mejoras-taller-2': { seed: 7, players: 1, setUp: (w) => choosing(w, [WickPumpkin, WildSeed, Seasoning]) },
  /** As in a game, with a single one of the workshop, and with a full team: in a small window they have little room. */
  'mejoras-taller-4': { seed: 7, players: 4, setUp: (w) => choosing(w, [WickPumpkin, GoodHand, HardGrain]) },

  /** At night, whoever has slow fire: two within reach, who catch up with slower ones. They outlive it: it has to be seen to go out. */
  'fuego-lento': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      atNight(w);
      w.players.get(0)!.upgrades = [SlowFire];
      place(w, 0, -190, 40);
      for (const [kind, x, y] of [
        [Tick, -126, 26],
        [Tick, -122, 56],
        [Pumpkin, -76, 24],
        [Pumpkin, -60, 72],
        [Wasp, -20, 100],
      ] as const)
        Object.assign(w.spawnEnemy(kind, x, y)!, { hp: 300, maxHp: 300 });
    },
  },

  /** The same with the oak sling. */
  'honda-roble': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      atNight(w);
      w.players.get(0)!.upgrades = [OakSling];
      place(w, 0, -120, 30);
      for (let i = 0; i < 4; i++) w.spawnEnemy(Tick, -60 + i * 9, 26 + (i % 2) * 8);
    },
  },

  /** Six grains in a row, against some who come one behind the other. */
  'mazorca-prieta': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      atNight(w);
      w.players.get(0)!.upgrades = [TightCob];
      place(w, 0, -190, 40);
      for (let i = 0; i < 4; i++)
        Object.assign(w.spawnEnemy(i === 1 ? Pumpkin : Tick, -40 + i * 26, 40)!, { hp: 90, maxHp: 90 });
    },
  },

  /** A pumpkin with a wick, thrown where they are about to be. */
  'calabaza-mecha': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      atNight(w);
      w.players.get(0)!.upgrades = [WickPumpkin];
      place(w, 0, -190, 40);
      for (let i = 0; i < 6; i++) w.spawnEnemy(i === 2 ? Wasp : Tick, 60 + (i % 3) * 18, 66 + i * 9);
    },
  },

  /** By day, some that are watered to grow wild: one is about to be pulled out, and another one wakes up in a moment. */
  'semilla-brava': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.setVillage(FORGED);
      startWithBeds(w);
      w.enemies = [];
      fillStore(w);
      w.players.get(0)!.upgrades = [WildSeed];
      const crops = [Crop.Corn, Crop.Chili, Crop.Pumpkin];
      for (let i = 0; i < 6; i++) {
        const crop = crops[i % 3],
          { restless } = CROPS[crop];
        Object.assign(w.plots[i], {
          stage: i < 3 ? Stage.Restless : i === 3 ? Stage.Dry : Stage.Ripe,
          crop,
          t: i < 3 ? restless - sec([5, 1.6, 2][i]) : 0,
          wild: i !== 3,
        });
      }
      place(w, 0, PLOTS[0].x, PLOTS[0].y + 14);
    },
  },

  /** By night, some go over a bed that has just been planted and is dry, and whoever plays has an onion for both things. */
  'llanto-riega': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.setSeeds([Crop.Corn, Crop.Chili, Crop.Onion]);
      atNight(w);
      w.players.get(0)!.upgrades = [WaterTears];
      for (const i of [6, 7, 8])
        Object.assign(w.plots[i], { stage: Stage.Dry, crop: [Crop.Corn, Crop.Chili, Crop.Onion][i - 6], t: 0 });
      place(w, 0, PLOTS[7].x + 90, PLOTS[7].y - 10);
      for (let i = 0; i < 4; i++)
        w.spawnEnemy(i === 1 ? Wasp : Tick, PLOTS[7].x - 24 + i * 16, PLOTS[7].y - 24 + (i % 2) * 12);
    },
  },

  /** At its mouth, with something of each kind to season. */
  sazon: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.setVillage(FORGED);
      startWithBeds(w);
      w.enemies = [];
      fillStore(w);
      w.food = 40;
      w.beastHp = 60;
      w.players.get(0)!.upgrades = [Seasoning];
      place(w, 0, MOUTH.x - 8, MOUTH.y + 6);
    },
  },

  /** Every awakened plant with its thorns, next to one of each without them. */
  espinas: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      // The drawings of the last one only come if somebody carries onions.
      w.setSeeds([Crop.Corn, Crop.Chili, Crop.Onion]);
      atNight(w);
      place(w, 0, -150, 60);
      Object.values(Awakened).forEach((kind, i) => {
        Object.assign(w.spawnEnemy(kind, -100 + i * 44, 30)!, { thorns: true });
        w.spawnEnemy(kind, -100 + i * 44, 84);
      });
    },
  },

  /** As noche-48, with everybody on slow fire: what the most of it that there can be costs to draw. */
  'brasas-48': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      atNight(w);
      surround(w, MAX_ENEMIES, 0.4, 1, EVERY_KIND);
      for (const e of w.enemies) Object.assign(e, { hp: 900, maxHp: 900, burn: sec(60), embers: true });
    },
  },

  /** By day, a full team in which each one has taken something else: who has which has to be seen. */
  'taller-4': {
    seed: 7,
    players: 4,
    setUp: (w) => {
      w.setVillage(FORGED);
      startWithBeds(w);
      w.enemies = [];
      fillStore(w);
      const has = [
        [OakSling, WickPumpkin],
        [SlowFire, WildSeed],
        [TightCob, Seasoning],
        [HardGrain, WaterTears],
      ];
      has.forEach((upgrades, id) => {
        w.players.get(id)!.upgrades = upgrades;
        place(w, id, -60 + id * 36, 88);
      });
    },
  },
} as const satisfies Record<string, Scenario>;
