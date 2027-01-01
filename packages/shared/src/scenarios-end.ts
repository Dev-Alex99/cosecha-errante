import { BEAST, HEART_RADIUS, sec } from './config.ts';
import {
  BIOMES,
  Building,
  Crop,
  ENEMIES,
  EnemyKind,
  Feat,
  LAST_REIGN,
  Upgrade,
  type BossKind,
} from './content/index.ts';
import { Leg } from './entities.ts';
import { atThePass, fallNight, lastStretch, place, plantFor, startWithBeds, type Scenario } from './scenario-parts.ts';
import { biomeOn } from './systems/biomes.ts';
import type { DayTale, DeedName, Harm } from './tale.ts';
import type { World } from './world.ts';

const { NestQueen, LastQueen, Tick } = EnemyKind;

/** Who waits in the land that this journey goes through then. */
const bossOf = (w: World, stretch: number): BossKind => BIOMES[biomeOn(w.route, w.seed, stretch)].boss ?? NestQueen;

/** A day like many others, except for what is said of it. */
const page = (day: number, harvested: number, harm: Harm[], more: Partial<DayTale> = {}): DayTale => ({
  day,
  stretch: Math.floor((day - 1) / 3),
  harvested,
  saved: 3,
  awakened: day % 3,
  shot: harvested,
  fed: 10 + day * 2,
  given: 0,
  killed: 8 + day * 4,
  harm,
  fell: [],
  built: [],
  ...more,
});
const bites = (life: number): Harm[] => [{ by: 'parasites', night: true, life }];
const blows = (by: BossKind, life: number): Harm[] => [{ by, night: true, life }];

/** What each one has done, by seat. */
function did(w: World, ...all: Partial<Record<DeedName, number>>[]): void {
  all.forEach((deeds, id) => {
    for (const [deed, times] of Object.entries(deeds))
      for (let i = 0; i < times; i++) w.chronicle().did(id, deed as DeedName);
  });
}

/** The end of a journey that already has something to tell. They are used by their name in `SCENARIOS`. */
export const END_SCENARIOS = {
  /** Four of them, and a stone more is the end of the last Queen. */
  'final-4': {
    seed: 7,
    players: 4,
    setUp: (w) => {
      startWithBeds(w);
      w.chronicle().goOn({
        days: [
          page(1, 8, bites(5)),
          page(2, 17, bites(12)),
          page(3, 24, blows(NestQueen, 34), { fell: [NestQueen], given: 14, built: [Building.Granary] }),
          page(4, 20, bites(9)),
          page(5, 28, []),
          page(6, 31, blows(bossOf(w, 1), 41), { fell: [bossOf(w, 1)], given: 19, built: [Building.Granary] }),
          page(7, 26, bites(18)),
          page(8, 35, bites(11), { awakened: 0 }),
          page(9, 30, [...blows(LastQueen, 78), ...bites(20)], { fell: [bossOf(w, 2)] }),
        ],
        ran: 214,
        healed: 96,
      });
      atThePass(w, 9);
      lastStretch(w);
      plantFor(w);
      // What they are remembered for can be worn: of this journey, the tree still has the last ones to tell.
      w.village = {
        v: 1,
        relics: [],
        works: {
          [Building.Granary]: { level: 2, given: [], relic: false },
          [Building.Inn]: { level: 2, given: [], relic: false },
        },
        feats: [Feat.Queen],
      };
      did(
        w,
        { fed: 61, harvested: 40, planted: 60, shot: 50 },
        { raised: 5, fed: 20, harvested: 41, planted: 55, shot: 58 },
        { saved: 17, fed: 25, harvested: 52, planted: 58, shot: 49 },
        { watered: 88, fed: 24, harvested: 47, planted: 63, shot: 55 },
      );
      w.players.get(0)!.upgrades = [Upgrade.GoodHand, Upgrade.HardGrain, Upgrade.BigRation];
      w.players.get(1)!.upgrades = [Upgrade.HardGrain, Upgrade.GoodHand];
      w.players.get(2)!.upgrades = [Upgrade.BigRation, Upgrade.HardGrain, Upgrade.GoodHand];
      w.players.get(3)!.upgrades = [Upgrade.GoodHand, Upgrade.BigRation];
      Object.assign(w, { leg: Leg.Return, night: true, clock: sec(8), beastHp: BEAST.hp * 0.6 });
      const queen = w.spawnEnemy(LastQueen, 40, -30)!;
      Object.assign(queen, { state: 'run', brood: LAST_REIGN.steps.length, hp: 1, cooldown: sec(3) });
      place(w, 0, 0, 20);
    },
  },

  /** Somebody alone, in the second land: a few bites and the beast falls. */
  'final-solo': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      startWithBeds(w);
      w.chronicle().goOn({
        days: [
          page(1, 6, bites(16)),
          page(2, 12, bites(24)),
          page(3, 19, blows(NestQueen, 38), { fell: [NestQueen], given: 6 }),
          page(4, 15, bites(21)),
        ],
        ran: 96,
        healed: 40,
      });
      fallNight(w, 5, sec(30));
      Object.assign(w, {
        stretch: 1,
        biome: biomeOn(w.route, w.seed, 1),
        food: 12,
        content: false,
        beastHp: ENEMIES[Tick].damage * 3,
      });
      w.village = {
        v: 1,
        relics: [],
        works: { [Building.Granary]: { level: 0, given: [4, 2, 0], relic: true } },
      };
      w.stock.fill(0);
      w.stock[Crop.Corn] = 1;
      w.players.get(0)!.upgrades = [Upgrade.HardGrain, Upgrade.BigRation];
      did(w, { fed: 66, harvested: 52, planted: 60, shot: 52, given: 6 });
      w.chronicle().today(w).harvested = 7;
      w.chronicle().hurt(w, 92, Tick);
      place(w, 0, 90, 60);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2,
          r = HEART_RADIUS + ENEMIES[Tick].radius + 2;
        w.spawnEnemy(Tick, Math.cos(a) * r, Math.sin(a) * r);
      }
    },
  },
} as const satisfies Record<string, Scenario>;
