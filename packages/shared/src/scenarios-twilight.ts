import { DAY_TICKS, NIGHT_TICKS, sec } from './config.ts';
import { EnemyKind } from './content/index.ts';
import { HORDE, fallNight, fillStore, place, plantAll, plantFor, surround, type Scenario } from './scenario-parts.ts';

const { Tick } = EnemyKind;

/** Those of `SCENARIOS` to look at how the light goes and comes back. All but the first, calm and near the head of the beast. */
export const OF_TWILIGHT = {
  /** Night falls after half a second, with enemies already there. */
  anochecer: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      w.day = 2;
      w.clock = DAY_TICKS - sec(0.5);
      fillStore(w);
      plantAll(w);
      surround(w, 18, 0.3, 0.6, HORDE);
    },
  },

  /** The last seconds of a day in the forest, with a team that has farmed all of it and one enemy left. */
  atardecer: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      Object.assign(w, { day: 2, clock: DAY_TICKS - sec(6), enemies: [] });
      fillStore(w);
      plantFor(w);
      place(w, 0, 236, 26);
      w.spawnEnemy(Tick, -150, 60);
    },
  },

  /** A second and a half before the end of a night that has gone well, with a few enemies left. */
  'noche-superada': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      fallNight(w, 2, NIGHT_TICKS - sec(1.5));
      fillStore(w);
      plantFor(w);
      place(w, 0, 236, 26);
      for (const [x, y] of [
        [-150, 60],
        [-190, -40],
        [20, 120],
      ])
        w.spawnEnemy(Tick, x, y);
    },
  },
} as const satisfies Record<string, Scenario>;
