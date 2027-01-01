import { BEAST, DAY_TICKS, MOUTH, sec } from './config.ts';
import { Crop } from './content/index.ts';
import { Deed } from './entities.ts';
import { fillStore, place, ripenAll, startWithBeds, type Scenario } from './scenario-parts.ts';
import { storeOf } from './seeds.ts';

/** Those of `SCENARIOS` about feeding the beast. */
export const OF_MOUTH = {
  /**
   * Next to the mouth of a beast that is hurt and has room for everything, with some of each crop: with a few it gets
   * content, and some seconds later it no longer is. Night falls after 12 seconds and the journey ends 14 further on: at
   * its pace it does not arrive before, and hurrying it does.
   */
  boca: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      w.enemies = [];
      w.clock = DAY_TICKS - sec(12);
      Object.assign(w, { food: 40, content: false, beastHp: BEAST.hp / 2, distance: BEAST.journey - 14 });
      fillStore(w);
      place(w, 0, MOUTH.x, MOUTH.y);
    },
  },

  /** The same with a beast that is almost full, and more corn than it wants. */
  harta: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      Object.assign(w, { enemies: [], clock: sec(20), food: 93, stock: storeOf(20, 1, 3) });
      place(w, 0, MOUTH.x, MOUTH.y);
    },
  },

  /** Four by day, with work in every bed. One has just fed the beast, and the first one is on their way there with food too. */
  'boca-4': {
    seed: 7,
    players: 4,
    setUp: (w) => {
      startWithBeds(w);
      Object.assign(w, { enemies: [], clock: sec(20), food: 40 });
      fillStore(w);
      ripenAll(w);
      place(w, 0, MOUTH.x - 70, MOUTH.y);
      place(w, 1, MOUTH.x, MOUTH.y - 10);
      w.begin(w.players.get(1)!, Deed.Feed, Crop.Corn);
    },
  },
} as const satisfies Record<string, Scenario>;
