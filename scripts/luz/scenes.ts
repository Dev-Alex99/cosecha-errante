import {
  BEAST,
  Biome,
  Crop,
  DASH,
  ENEMIES,
  EnemyKind,
  FROST,
  LAVA,
  Leg,
  NO_OWNER,
  PLOTS,
  Shot,
  TEARS,
  sec,
  type BiomeId,
  type World,
} from '../../packages/shared/src/index.ts';
import { SCENARIOS, type Scenario } from '../../packages/shared/src/scenarios.ts';

// What is looked at to measure the light.

const change = (scenario: Scenario, more: (w: World) => void): Scenario => ({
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

/** The same for the turnips, with one parasite of each kind in the last places. */
export const ROOTS: Scenario = {
  seed: 7,
  players: 1,
  setUp(w) {
    w.setSeeds([Crop.Corn, Crop.Chili, Crop.Turnip]);
    w.start();
    w.enemies = [];
    Object.assign(w, { day: 2, night: true, clock: sec(5) });
    const { Turnip, Tick, Wasp, Locust } = EnemyKind;
    [Turnip, Turnip, Turnip, Tick, Wasp, Locust].forEach((kind, i) => {
      const e = w.spawnEnemy(kind, i * 44 - 110, 96, true)!;
      if (i === 1) e.state = 'under';
      if (i === 2) e.state = 'dizzy';
    });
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

/** On a bed of the volcano, in its last night, which is when it is called. */
export const POOL = { ...PLOTS[1], rx: LAVA.rx, ry: LAVA.ry };
/** What an onion leaves there, after the warning: whoever comes last goes over the rest of its layer. */
export const weep = (w: World, { x, y }: { x: number; y: number }): void => {
  w.launch({ kind: Shot.Tears, owner: 0, x, y, vx: 0, vy: 0, life: TEARS.lasts, damage: 0, hits: 1 });
};
/**
 * How far from there another warning is seen through the same tears, that make way for it, and does not touch the place
 * that is measured: what the line of the first one is compared with.
 */
export const ASIDE_OF = 2 * TEARS.rx - 1;
export const lavaAt = (kind: typeof Shot.Swell | typeof Shot.Lava | null, wet = false): Scenario => ({
  seed: 7,
  players: 1,
  setUp(w) {
    w.setRoute(Biome.Volcano);
    w.start();
    w.enemies = [];
    Object.assign(w, { leg: Leg.LastNight, distance: BEAST.journey, night: true, clock: sec(5) });
    const { x, y } = POOL;
    // As soon as it starts: later there is more to see each time.
    if (kind !== null) w.launch({ kind, owner: NO_OWNER, x, y, vx: 0, vy: 0, life: LAVA.warns, damage: 0, hits: 1 });
    if (!wet) return;
    weep(w, POOL);
    // In both pictures: the only difference is the line.
    w.launch({
      kind: Shot.Swell,
      owner: NO_OWNER,
      x: x + ASIDE_OF,
      y,
      vx: 0,
      vy: 0,
      life: LAVA.warns,
      damage: 0,
      hits: 1,
    });
  },
});

/** The same in the lands of ice, away from the beds: there the floor is whole. */
export const RIME = { x: 120, y: 60, rx: FROST.rx, ry: FROST.ry };
/** From its mane to its ribs: the rest of it, that is thinner, has as much floor as body. */
export const TRUNK = { x: RIME.x, y: RIME.y - 34, rx: 22, ry: 12 };
export const iceAt = (night: boolean, put: (w: World) => void = () => {}): Scenario => ({
  seed: 7,
  players: 1,
  setUp(w) {
    w.setRoute(Biome.Ice);
    w.start();
    w.enemies = [];
    Object.assign(w, { leg: Leg.LastNight, distance: BEAST.journey, night, clock: sec(5) });
    put(w);
  },
});
const { x, y } = RIME;
export const breath = (w: World, aside = 0): void => {
  w.launch({ kind: Shot.Frost, owner: NO_OWNER, x: x + aside, y, vx: 0, vy: 0, life: FROST.warns, damage: 0, hits: 1 });
};
export const hunger = (w: World): void =>
  void Object.assign(w.spawnEnemy(EnemyKind.WhiteHunger, x, y)!, { state: 'choke' });

/** Along a row without beds. She is at one end, and one of its sides is looked at far from her. */
const WAY = { from: -160, to: 150, y: 92 };
/** Milliseconds until the page draws it, and it is not over yet. */
export const TOLD = 400;
export const SIDE = { x: 30, y: WAY.y - DASH.wide, rx: 60, ry: 1.5 };
export const laneAt = (biome: BiomeId): Scenario => ({
  seed: 7,
  players: 1,
  setUp(w) {
    w.setRoute(biome);
    w.start();
    w.enemies = [];
    Object.assign(w, { leg: Leg.LastNight, distance: BEAST.journey, night: true, clock: sec(5) });
    // She has decided where she goes, but it is not told yet.
    Object.assign(w.spawnEnemy(EnemyKind.NestQueen, WAY.from, WAY.y)!, { state: 'aim', dx: WAY.to, dy: WAY.y });
  },
});
export const tellHerWay = (w: World): void => {
  w.enemies[0].age = 0;
  w.launch({ kind: Shot.Rush, owner: NO_OWNER, x: WAY.to, y: WAY.y, vx: 0, vy: 0, life: sec(1), damage: 0, hits: 1 });
};

export const EMPTY_NIGHT: Scenario = {
  seed: 7,
  players: 1,
  setUp(w) {
    w.start();
    Object.assign(w, { day: 2, night: true });
    // Not even the nest of the day: what comes out of it would walk over the floor that is measured.
    w.enemies = [];
  },
};

export const TEAM_BY_DAY = change(SCENARIOS.juntos, (w) => void Object.assign(w, { night: false, clock: sec(5) }));
/** The same camera, with the other three far away. */
export const ALONE = change(SCENARIOS.juntos, (w) => {
  for (const { id, mover } of w.players.values()) if (id > 0) mover.x = -2000;
});

/** Away from the paths and the plots, where each biome has the most of its own floor. */
export const POSTS = [
  { x: 190, y: 60 },
  { x: 190, y: -60 },
  { x: -190, y: -60 },
  { x: -190, y: 60 },
];
/** By day, each one at a post, or where they do not cover any. */
export const postedAt = (posts: typeof POSTS): Scenario => ({
  seed: 7,
  players: POSTS.length,
  setUp(w) {
    w.start();
    w.enemies = [];
    for (const { id, mover } of w.players.values()) Object.assign(mover, posts[id]);
  },
});
export const ASIDE = POSTS.map(({ x }) => ({ x, y: 0 }));
