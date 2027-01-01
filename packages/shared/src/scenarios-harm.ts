import { HEART_RADIUS, PLAYER, PLOTS, sec } from './config.ts';
import { Crop, ENEMIES, EnemyKind } from './content/index.ts';
import { EAT } from './content/enemies/locust.ts';
import { COMMON } from './content/enemies/states.ts';
import { fallNight, fillStore, place, ripenAll, startWithBeds, type Scenario } from './scenario-parts.ts';

const { Tick, Locust } = EnemyKind;

/** What goes wrong because of an enemy. As the rest, they are not exported by index.ts. */
export const HARM_SCENARIOS = {
  /** The beast falls about a second later if nobody helps. */
  derrota: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      fallNight(w, 3, sec(30));
      w.beastHp = ENEMIES[Tick].damage * 3;
      Object.assign(w, { food: 12, content: false });
      w.distance = 150;
      w.stock.fill(0);
      w.stock[Crop.Corn] = 1;
      // Beyond the distance at which a tick would leave the heart for the player.
      place(w, 0, 90, 60);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2,
          r = HEART_RADIUS + ENEMIES[Tick].radius + 2;
        w.spawnEnemy(Tick, Math.cos(a) * r, Math.sin(a) * r);
      }
    },
  },

  /**
   * By day, in the first second: who plays falls, the other one gets up alone, a plant of each crop is eaten, what nobody has
   * picked up dries and the heart takes a bite.
   */
  percances: {
    seed: 7,
    players: 2,
    setUp: (w) => {
      startWithBeds(w);
      Object.assign(w, { enemies: [], clock: sec(20) });
      fillStore(w);
      ripenAll(w);
      place(w, 0, 0, 84);
      place(w, 1, 60, 84);
      w.players.get(0)!.hp = 1;
      // The other one may walk away from whoever could help them.
      Object.assign(w.players.get(1)!, { hp: 0, downed: true, downT: PLAYER.selfReviveTicks - sec(0.5) });
      // Before anybody shoots them.
      const ready = { state: 'warn', age: COMMON.warn.ticks - 4 };
      Object.assign(w.spawnEnemy(Tick, -12, 84)!, ready);
      Object.assign(w.spawnEnemy(Tick, 22, 0)!, ready);
      w.seeds.forEach((crop, i) => {
        const { x, y } = PLOTS[i];
        Object.assign(w.spawnEnemy(Locust, x, y)!, { state: 'eat', age: EAT - sec(0.5) });
        w.pickups.push({ id: w.newId(), crop, x: -20 + i * 30, y: 140, lives: [sec(0.6)], stays: false });
      });
    },
  },
} satisfies Readonly<Record<string, Scenario>>;
