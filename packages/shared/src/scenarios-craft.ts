import { MAX_ENEMIES, SAP, sec } from './config.ts';
import { Building, EnemyKind, Upgrade } from './content/index.ts';
import { EVERY_KIND, fallNight, fillStore, place, startWithBeds, surround, type Scenario } from './scenario-parts.ts';
import { offerUpgrade } from './systems/sap.ts';
import { RUINS, type Village } from './village.ts';
import type { World } from './world.ts';

const { Tick, Wasp, Pumpkin } = EnemyKind;
const { SlowFire, OakSling, HardGrain, Patience } = Upgrade;
/** A journey that starts with the workshop on its feet. */
const FORGED: Village = { ...RUINS, works: { [Building.Workshop]: { level: 1, given: [], relic: false } } };

function atNight(w: World): void {
  w.setVillage(FORGED);
  startWithBeds(w);
  fallNight(w, 2, sec(10));
  fillStore(w);
}

/** What the upgrades of the workshop give and take. As the rest, they are not exported by index.ts. */
export const CRAFT_SCENARIOS = {
  /** By day, with a choice open that has one of the workshop. */
  'mejoras-taller': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.setVillage(FORGED);
      startWithBeds(w);
      w.enemies = [];
      fillStore(w);
      w.sap = SAP.opens[0];
      offerUpgrade(w, w.players.get(0)!);
      w.players.get(0)!.offer = [Patience, SlowFire, OakSling];
      place(w, 0, 0, 80);
    },
  },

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
      const has = [[OakSling], [SlowFire], [SlowFire, OakSling], [HardGrain]];
      has.forEach((upgrades, id) => {
        w.players.get(id)!.upgrades = upgrades;
        place(w, id, -60 + id * 36, 88);
      });
    },
  },
} as const satisfies Record<string, Scenario>;
