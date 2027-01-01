import { BEAST, Crop, ENEMIES, EnemyKind, Leg, sec, type World } from '../../packages/shared/src/index.ts';
import { SCENARIOS, type Scenario } from '../../packages/shared/src/scenarios.ts';

// What `pnpm luz` looks at, when no scenario of the game is as still as it needs.

export const change = (scenario: Scenario, more: (w: World) => void): Scenario => ({
  ...scenario,
  setUp(w) {
    scenario.setUp(w);
    more(w);
  },
});

/** The same night, as the last one. */
export const asLast = (scenario: Scenario): Scenario =>
  change(scenario, (w) => void Object.assign(w, { leg: Leg.LastNight, distance: BEAST.journey }));

/** The enemies of noche-48, still while night falls: from one moment to the next only the light changes. */
export const NIGHTFALL = change(SCENARIOS['noche-48'], (w) => {
  w.night = false;
  w.step = () => {
    w.tick++;
    w.night = true;
  };
});

/** The same ones, still while it ends. */
export const DAYBREAK = change(SCENARIOS['noche-48'], (w) => {
  w.step = () => {
    w.tick++;
    w.night = false;
  };
});

/**
 * Wasps all over the shell, still while night falls. Where they come in a game depends on who else comes, and it is the
 * floor under them that hides them: these are where it has done it (#300), and what is between.
 */
export const WASPS: Scenario = {
  seed: 7,
  players: 1,
  setUp(w) {
    w.start();
    w.enemies = [];
    Object.assign(w, { day: 2, night: false, clock: sec(5) });
    for (const [x, y] of SPOTS) w.spawnEnemy(EnemyKind.Wasp, x, y);
    w.step = () => {
      w.tick++;
      w.night = true;
    };
  },
};
const SPOTS = [
  [184, -23],
  [-222, -40],
  [182, 115],
  [-40, 86],
  [-180, 40],
  [-150, -75],
  [-100, 110],
  [-95, 5],
  [-60, -45],
  [40, 110],
  [60, -60],
  [95, 40],
  [130, 85],
  [140, -95],
  [225, 45],
  [-170, 105],
] as const;

/** One of each size, away from the lanterns. The pack with its drawings only comes for whoever carries onions. */
export const PEELED: Scenario = {
  seed: 7,
  players: 1,
  setUp(w) {
    w.setSeeds([Crop.Corn, Crop.Chili, Crop.Onion]);
    w.start();
    w.enemies = [];
    Object.assign(w, { day: 2, night: true, clock: sec(5) });
    const { hp } = ENEMIES[EnemyKind.Onion];
    for (const less of [0, 1, 2, 3, 4])
      w.spawnEnemy(EnemyKind.Onion, less * 60 - 120, 96, true)!.hp = hp * (1 - less / 5);
  },
};

export const PUMPKIN = { x: 90, y: 30 };
/** About to land its blow. */
export const warningAt = (night: boolean): Scenario => ({
  seed: 7,
  players: 1,
  setUp(w) {
    w.start();
    Object.assign(w, { day: 2, night, clock: sec(5) });
    w.spawnEnemy(EnemyKind.Pumpkin, PUMPKIN.x, PUMPKIN.y)!.state = 'raise';
  },
});

/** The same, while the night falls or ends: only the light changes. */
export const turningAt = (night: boolean): Scenario =>
  change(warningAt(!night), (w) => {
    w.step = () => {
      w.tick++;
      w.night = night;
    };
  });
