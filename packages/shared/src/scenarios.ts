import {
  BEAST,
  DAY_TICKS,
  HEART_RADIUS,
  MAX_ENEMIES,
  MOUTH,
  PICKUP,
  PLAYER,
  PLOTS,
  SAP,
  Stage,
  sec,
} from './config.ts';
import { Biome, CROPS, Crop, ENEMIES, EnemyKind, Upgrade } from './content/index.ts';
import { Deed, Leg } from './entities.ts';
import { computeStats } from './stats.ts';
import { OF_ONION } from './scenarios-onion.ts';
import { OF_SHELL } from './scenarios-shell.ts';
import {
  COMERS,
  EVERY_KIND,
  HORDE,
  fallNight,
  fillStore,
  place,
  plantAll,
  ripenAll,
  startWithBeds,
  surround,
  type Scenario,
} from './scenario-parts.ts';
import { CRAFT_SCENARIOS } from './scenarios-craft.ts';
import { EMBER_SCENARIOS } from './scenarios-ember.ts';
import { END_SCENARIOS } from './scenarios-end.ts';
import { HUNGER_SCENARIOS } from './scenarios-hunger.ts';
import { PASS_SCENARIOS } from './scenarios-pass.ts';
import { VILLAGE_SCENARIOS } from './scenarios-village.ts';
import { QUEEN_SCENARIOS } from './scenarios-queen.ts';
import { storeOf } from './seeds.ts';
import { gainSap } from './systems/sap.ts';

export { buildWorld, type Scenario } from './scenario-parts.ts';

const { Tick, Wasp, Locust, Corn, Chili, Pumpkin } = EnemyKind;

/**
 * Named situations, used by the tests and by `pnpm ver`. Not exported by index.ts, so that they never reach a build.
 * Each one always gives the same world: it has a fixed seed and players with ids from 0.
 */
export const SCENARIOS = {
  /** A new game, still in the lobby: whoever uses it goes through the real start. */
  humo: { seed: 7, players: 1, setUp: () => {} },

  /** By day, with every crop in every stage and a full store. The restless plants wake up in a few seconds. */
  granja: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      w.clock = sec(20);
      fillStore(w);
      plantAll(w);
    },
  },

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

  ...PASS_SCENARIOS,
  ...EMBER_SCENARIOS,
  ...HUNGER_SCENARIOS,
  ...VILLAGE_SCENARIOS,
  ...CRAFT_SCENARIOS,
  ...QUEEN_SCENARIOS,
  ...END_SCENARIOS,

  /**
   * By day, an awakened plant about to die in front of the player, whose sap is what the first choice lacks. With this
   * seed, the heavy pulp is the first card.
   */
  savia: {
    seed: 9,
    players: 1,
    setUp: (w) => {
      w.start();
      w.clock = sec(20);
      fillStore(w);
      w.enemies = [];
      w.sap = SAP.opens[0] - 1;
      place(w, 0, -90, 80);
      w.spawnEnemy(Corn, -20, 80)!.hp = 1;
      w.spawnEnemy(EnemyKind.Nest, -150, 90)!.brood = 4;
    },
  },

  /** At night, whoever has the grain that goes through people, with a queue of enemies in front. */
  'grano-duro': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      fallNight(w, 2, sec(10));
      fillStore(w);
      w.enemies = [];
      Object.assign(w.players.get(0)!, { upgrades: [Upgrade.HardGrain] });
      place(w, 0, -120, 80);
      for (let i = 0; i < 6; i++) w.spawnEnemy(i === 2 ? Corn : Tick, -70 + (i >> 1) * 26, 74 + (i % 2) * 12);
    },
  },

  /** By day, with nobody around, the three crops get restless 8 seconds apart: the one next to the player, at once. */
  aviso: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      w.enemies = [];
      const restless = [
        [7, Crop.Corn],
        [10, Crop.Chili],
        [1, Crop.Pumpkin],
      ] as const;
      restless.forEach(([plot, crop], i) => {
        const t = CROPS[crop].ripe - sec(0.5 + i * 8);
        w.plots[plot] = { stage: Stage.Ripe, crop, t, patience: 1, compost: false, frozen: false };
      });
      place(w, 0, -84, 100);
    },
  },

  /** The same, just when night falls. */
  'aviso-noche': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      SCENARIOS.aviso.setUp(w);
      w.clock = DAY_TICKS - sec(0.5);
    },
  },

  /**
   * At night, a team of four with several plants about to wake up, each one with its own time. The player is at the
   * other end of the shell, from where some of them are not seen.
   */
  avisos: {
    seed: 7,
    players: 4,
    setUp: (w) => {
      startWithBeds(w);
      fallNight(w, 2, sec(10));
      const { patience } = computeStats([Upgrade.Patience]);
      for (const [plot, crop, left, own] of [
        [19, Crop.Chili, 3, 1],
        [6, Crop.Corn, 4.5, 1],
        [1, Crop.Pumpkin, 6, 1],
        [7, Crop.Pumpkin, 7, patience],
        [10, Crop.Corn, 8.5, patience],
      ] as const)
        w.plots[plot] = {
          stage: Stage.Restless,
          crop,
          t: CROPS[crop].restless - sec(left) / own,
          patience: own,
          compost: false,
          frozen: false,
        };
      place(w, 0, 262, 20);
      place(w, 1, -40, -60);
      place(w, 2, 30, 70);
      place(w, 3, 150, -40);
    },
  },

  /**
   * Whoever has the three of the farm, among plants that they watered and one that they did not, of each stage. Next to
   * them there is one to water and one to pull out, and the mouth is not far. Night falls after 10 seconds.
   */
  'mejoras-granja': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      w.clock = DAY_TICKS - sec(10);
      Object.assign(w, { enemies: [], food: 40 });
      w.stock = storeOf(2, 1, 1);
      const me = w.players.get(0)!;
      me.upgrades = [Upgrade.GoodHand, Upgrade.Patience, Upgrade.BigRation];
      const { patience } = w.statsOf(0);
      const { Dry, Growing, Ripe, Restless } = Stage;
      for (const [plot, stage, crop, age, own] of [
        [0, Restless, Crop.Corn, 0, 1],
        [1, Restless, Crop.Corn, 0, patience],
        [2, Ripe, Crop.Chili, 0.2, patience],
        [3, Restless, Crop.Pumpkin, 0, patience],
        [4, Dry, Crop.Corn, 0, 1],
        [5, Restless, Crop.Corn, 0, patience],
        [6, Growing, Crop.Corn, 0.1, patience],
        [7, Growing, Crop.Chili, 0.6, patience],
        [8, Growing, Crop.Chili, 0.6, 1],
        [9, Ripe, Crop.Corn, 0.2, 1],
        [10, Ripe, Crop.Corn, 0.2, patience],
        [11, Ripe, Crop.Pumpkin, 0.2, patience],
      ] as const) {
        const { grow, ripe, restless } = CROPS[crop];
        const t = Math.round((stage === Growing ? grow : stage === Ripe ? ripe : restless) * age);
        w.plots[plot] = { stage, crop, t, patience: own, compost: false, frozen: false };
      }
      place(w, 0, PLOTS[4].x + 2, PLOTS[4].y + 14);
    },
  },

  /**
   * What scarcity must make clear: a full store, a restless plant that does not fit in it, a harvest on the ground of
   * which a part is about to disappear, and an awakened plant nobody attends on its way to the heart.
   */
  escasez: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      w.clock = sec(20);
      fillStore(w);
      const [ripe] = PLOTS;
      place(w, 0, ripe.x, ripe.y + 14);
      w.plots[0] = { stage: Stage.Ripe, crop: Crop.Corn, t: 0, patience: 1, compost: false, frozen: false };
      for (let i = 0; i < 6; i++) {
        // Half of them fell long ago.
        if (i === 3) for (const { lives } of w.pickups) lives.fill(sec(4));
        w.dropPickup(i % w.seeds.length === 0 ? Crop.Corn : Crop.Chili, ripe.x - 40, ripe.y + 30);
      }
      w.spawnEnemy(Chili, 150, 60);
    },
  },

  /**
   * Heaps of every size, part of each to go in twelve seconds, a ripe plant of which only a little fits in the store and, next to
   * one of them, an awakened one that falls at the first blow.
   */
  montones: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      w.enemies = [];
      w.stock = storeOf(w.shell().barn - 2, 0, 0);
      place(w, 0, PLOTS[8].x, PLOTS[8].y);
      Object.assign(w.plots[8], { stage: Stage.Ripe, crop: Crop.Corn });
      [1, 2, 3, 5, 8, 24].forEach((units, i) => {
        for (const crop of w.seeds) {
          const lives = Array.from({ length: units }, (_, n) => (n < units / 3 ? sec(12) : PICKUP.life));
          w.pickups.push({
            id: w.newId(),
            crop,
            x: -190 + i * 76,
            y: crop === Crop.Corn ? 60 : 30 - crop * 60,
            lives,
            stays: false,
          });
        }
      });
      w.spawnEnemy(Chili, -38, -30)!.hp = 1;
    },
  },

  /** The worst case for performance and legibility: a night with as many enemies as the game allows, of every kind. */
  'noche-48': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      fallNight(w, 2, sec(20));
      w.beastHp = 212;
      fillStore(w);
      plantAll(w);
      surround(w, MAX_ENEMIES, 0.4, 1, EVERY_KIND);
    },
  },

  /** A full team in the thick of it, with every plot ripe: denser than noche-48, which spreads the enemies. */
  'pelea-48': {
    seed: 7,
    players: 4,
    setUp: (w) => {
      startWithBeds(w);
      fallNight(w, 2, sec(5));
      fillStore(w);
      ripenAll(w);
      place(w, 0, 30, 34);
      place(w, 1, -50, -30);
      place(w, 2, 60, -30);
      place(w, 3, -40, 44);
      surround(w, MAX_ENEMIES, 0.2, 0.62, HORDE);
    },
  },

  /** That same night with an upgrade to choose, and the player at the lower edge: where the cards could hide the most. */
  'mejoras-noche': {
    seed: 7,
    players: 4,
    setUp: (w) => {
      SCENARIOS['pelea-48'].setUp(w);
      w.sap = SAP.opens[0] - 1;
      gainSap(w);
      place(w, 0, 0, 130);
    },
  },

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

  /** Half a second before the beast leaves the village for the volcano: some plants are halfway through a stage. */
  amanecer: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      Object.assign(w, { leg: Leg.Village, day: 3, clock: DAY_TICKS - sec(0.5), route: Biome.Volcano });
      w.enemies = [];
      plantAll(w);
    },
  },

  ...OF_SHELL,
  ...OF_ONION,

  /** A full team shoulder to shoulder at night, next to the heart and with no enemies: all their lights in one place. */
  juntos: {
    seed: 7,
    players: 4,
    setUp: (w) => {
      startWithBeds(w);
      fallNight(w, 2, 0);
      place(w, 0, 32, 24);
      place(w, 1, 56, 24);
      place(w, 2, 32, 44);
      place(w, 3, 56, 44);
    },
  },

  /**
   * By day, a nest of each: shut, about to break because it burns, and already open. Two players are next to the first
   * one, where corn does nothing and chilli and pumpkin break it.
   */
  nidos: {
    seed: 7,
    players: 2,
    setUp: (w) => {
      startWithBeds(w);
      w.clock = sec(20);
      fillStore(w);
      w.enemies = [];
      const [, burning, broken] = [-60, 40, 160].map((x) => w.spawnEnemy(EnemyKind.Nest, x, 110)!);
      for (const nest of w.enemies) nest.brood = 6;
      burning.burn = sec(1.5);
      burning.hp = 5;
      w.killEnemy(broken);
      w.events.length = 0;
      place(w, 0, -110, 100);
      place(w, 1, -20, 120);
    },
  },

  /** One of each kind that comes at night and nobody else, to look at what each one does. New ones appear here by themselves. */
  enemigos: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      fallNight(w, 2, 0);
      fillStore(w);
      surround(w, COMERS.length, 0.6, 0.75, COMERS);
    },
  },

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

  /** A full team at night, one of them down next to a teammate. */
  'cuatro-jugadores': {
    seed: 7,
    players: 4,
    setUp: (w) => {
      startWithBeds(w);
      fallNight(w, 2, sec(10));
      fillStore(w);
      plantAll(w);
      place(w, 0, 40, 30);
      place(w, 1, -60, -40);
      place(w, 2, 70, -50);
      place(w, 3, 62, 44);
      const fallen = w.players.get(3)!;
      fallen.hp = 0;
      fallen.downed = true;
      w.players.get(1)!.hp = PLAYER.hp / 2;
      surround(w, 14, 0.6, 1, [Tick, Tick, Wasp, Locust]);
    },
  },

  /**
   * What `pnpm medir` measures: a full team firing everything at 48 enemies, with every plot ripe. Nobody falls, so the
   * load stays the same for as long as the plots last.
   */
  estres: {
    seed: 7,
    players: 4,
    setUp: (w) => {
      const ENDLESS = 60_000;
      startWithBeds(w);
      fallNight(w, 2, 0);
      w.beastHp = ENDLESS;
      w.stock.fill(ENDLESS);
      ripenAll(w);
      surround(w, MAX_ENEMIES, 0.2, 1, [Tick, Wasp, Corn, Tick, Chili, Wasp, Tick, Pumpkin]);
      for (const who of [...w.players.values(), ...w.enemies]) who.hp = ENDLESS;
      for (const e of w.enemies) e.maxHp = ENDLESS;
    },
  },

  /** A team of four sets off, and the beds that a single player does not have open in front of them. */
  huertos: {
    seed: 7,
    players: 4,
    setUp: (w) => {
      w.start();
      w.enemies = [];
      fillStore(w);
    },
  },

  /** At night, a teammate without a connection between the player and the enemies: nothing touches them. */
  ausente: {
    seed: 7,
    players: 2,
    setUp: (w) => {
      startWithBeds(w);
      fallNight(w, 2, sec(10));
      place(w, 0, 60, 40);
      place(w, 1, 100, 40);
      w.setAbsent(1, true);
      for (let i = 0; i < 5; i++) w.spawnEnemy(i % 2 ? Wasp : Tick, 130 + i * 12, 20 + i * 12);
    },
  },
} as const satisfies Record<string, Scenario>;

export type ScenarioName = keyof typeof SCENARIOS;
