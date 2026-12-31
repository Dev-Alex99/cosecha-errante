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
