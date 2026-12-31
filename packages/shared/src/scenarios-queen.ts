import { BEAST, NIGHT_TICKS, PLOTS, Stage, sec } from './config.ts';
import { Crop, EnemyKind, FIRST_REIGN, LAST_REIGN, Nest, type StateOf } from './content/index.ts';
import { Leg, type Enemy } from './entities.ts';
import {
  HORDE,
  atThePass,
  lastStretch,
  place,
  plantFor,
  queenOn,
  startWithBeds,
  surround,
  type Scenario,
} from './scenario-parts.ts';
import type { World } from './world.ts';

type Doing = StateOf<typeof EnemyKind.NestQueen>;

/** She has already gone down that many of her steps, and does that. */
function after(queen: Enemy, steps: number, state: Doing): Enemy {
  const { steps: all } = queen.kind === EnemyKind.LastQueen ? LAST_REIGN : FIRST_REIGN;
  return Object.assign(queen, { state, age: 0, brood: steps, hp: queen.maxHp * all[steps - 1][0], cooldown: 0 });
}
const BARE = FIRST_REIGN.steps.length,
  LAST_BARE = LAST_REIGN.steps.length;

/** The end of the journey, once the light has gone out and she is back. */
function returned(w: World, x: number, y: number): Enemy {
  startWithBeds(w);
  atThePass(w, 9);
  lastStretch(w);
  Object.assign(w, { leg: Leg.Return, night: true, clock: sec(8) });
  return Object.assign(w.spawnEnemy(EnemyKind.LastQueen, x, y)!, { state: 'walk' });
}
const ripe = (w: World, ...plots: number[]): void => {
  for (const i of plots)
    Object.assign(w.plots[i], { stage: Stage.Ripe, crop: i % 3, t: 0, patience: 1, compost: false });
};

/** The last boss of the journey is about to fall, whichever it is: here nobody else is left, and the night is over. */
function lastDawn(w: World): void {
  startWithBeds(w);
  atThePass(w, 9);
  lastStretch(w);
  plantFor(w);
  Object.assign(w, { leg: Leg.LastNight, night: true, clock: NIGHT_TICKS - sec(1), beastHp: BEAST.hp * 0.7 });
  surround(w, 14, 0.55, 0.95, HORDE);
}

/** In her second phase, hurt, and with half a second to go until she has been left alone for long enough. */
function almostMends(w: World): void {
  w.start();
  const queen = after(queenOn(w, 70, -50), 2, 'walk');
  Object.assign(queen, { hp: queen.maxHp * 0.5, dx: sec(30), alone: (FIRST_REIGN.mends?.alone ?? 0) - sec(0.5) });
  place(w, 0, -40, 20);
}

/** Those of the Queen. They are used by their name in `SCENARIOS`, as all the others. */
export const QUEEN_SCENARIOS = {
  /** Her second phase: she lays a nest at once, with chilli in the store and somebody close enough to use it. */
  'reina-anida': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      after(queenOn(w, -70, -50), 1, 'walk');
      place(w, 0, 20, -10);
    },
  },

  /** Nobody attacks her: she makes her gown anew, and gets back a good part of her life. */
  'reina-se-rehace': { seed: 7, players: 1, setUp: almostMends },
  /** The same, but whoever is there does not let her. */
  'reina-cortada': { seed: 7, players: 1, setUp: almostMends },

  /** A stone more and her gown breaks. */
  'reina-se-rompe': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      const queen = after(queenOn(w, 90, -40), BARE - 1, 'walk');
      Object.assign(queen, { hp: queen.maxHp * FIRST_REIGN.steps[BARE - 1][0] + 1, dx: sec(8) });
      place(w, 0, 0, 20);
    },
  },

  /** Her third phase: she charges at whoever is there, over two ripe plants. */
  'reina-embiste': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      after(queenOn(w, -170, -60), BARE, 'run');
      ripe(w, 0, 1);
      place(w, 0, -20, -90);
    },
  },

  /**
   * The same with a plant that is about to wake up in her way: it does, and she runs into it. She has more life than she
   * should by then, to be seen stuck after the blast.
   */
  'reina-choca': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      const queen = after(queenOn(w, PLOTS[1].x - 110, PLOTS[1].y), BARE, 'run');
      queen.hp = queen.maxHp;
      Object.assign(w.plots[1], { stage: Stage.Restless, crop: Crop.Pumpkin, t: 0, patience: 1, compost: false });
      place(w, 0, PLOTS[1].x + 60, PLOTS[1].y);
    },
  },

  /** With the whole team, who have hurt her in turns. */
  'reina-embiste-4': {
    seed: 7,
    players: 4,
    setUp: (w) => {
      startWithBeds(w);
      after(queenOn(w, -40, -110), BARE, 'run');
      plantFor(w);
      surround(w, 8, 0.6, 0.95, HORDE);
    },
  },

  /** A second before the last dawn, which is not one: the light goes out and she comes back. */
  'aurora-falsa': { seed: 7, players: 1, setUp: lastDawn },
  'aurora-falsa-4': { seed: 7, players: 4, setUp: lastDawn },

  /** She is already back, among ripe plants. */
  'ultima-reina': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      returned(w, 40, -60);
      ripe(w, 0, 1, 4);
      place(w, 0, -40, 20);
    },
  },

  /** All that she can do at once: two of her nests, a full team and what has come out of the others. */
  'ultima-reina-4': {
    seed: 7,
    players: 4,
    setUp: (w) => {
      after(returned(w, 0, -80), 1, 'walk');
      plantFor(w);
      for (const [x, y] of [
        [-150, 40],
        [140, 60],
      ])
        w.spawnEnemy(Nest.Brood, x, y)!.brood = 6;
      surround(w, 12, 0.5, 0.95, HORDE);
    },
  },

  /** A second before she loses her patience: she roars, and from then on each bite is worse. */
  'ultima-reina-furiosa': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      after(returned(w, 40, -30), LAST_BARE, 'run');
      Object.assign(w, { clock: NIGHT_TICKS, overtime: LAST_REIGN.patience - sec(1) });
      ripe(w, 0, 1, 4);
    },
  },

  /** Without her gown: two charges in a row before she gets stuck. */
  'ultima-reina-embiste': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      after(returned(w, 150, -30), LAST_BARE, 'run');
      place(w, 0, 20, 10);
    },
  },

  /** A stone more and the journey is over. */
  'ultima-reina-cae': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      Object.assign(after(returned(w, 90, -30), LAST_BARE, 'run'), { hp: 1, cooldown: sec(3) });
      plantFor(w);
      surround(w, 8, 0.6, 0.95, HORDE);
      place(w, 0, 0, 20);
    },
  },
  'ultima-reina-cae-4': {
    seed: 7,
    players: 4,
    setUp: (w) => {
      Object.assign(after(returned(w, 40, -30), LAST_BARE, 'run'), { hp: 1, cooldown: sec(3) });
      plantFor(w);
      surround(w, 8, 0.6, 0.95, HORDE);
    },
  },
} as const satisfies Record<string, Scenario>;
