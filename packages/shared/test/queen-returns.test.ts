import { describe, expect, it } from 'vitest';
import {
  BEAST,
  BIOMES,
  Biome,
  CROPS,
  Crop,
  Difficulty,
  ENEMIES,
  EnemyKind,
  Ev,
  LAST_NIGHT,
  LAST_REIGN,
  Leg,
  NIGHT_TICKS,
  NO_OWNER,
  PLOTS,
  Phase,
  QUEEN,
  STRETCHES,
  Shot,
  Stage,
  World,
  decodeSnapshot,
  encodeSnapshot,
  sec,
  type BiomeId,
  type Enemy,
  storeOf,
} from '../src/index.ts';
import { awakened } from './queen-scene.ts';

/** The last tick of the last night of the journey, in that biome. */
function ending(route: BiomeId = Biome.Volcano, players = 1): World {
  const w = new World(7);
  w.setRoute(route);
  for (let id = 0; id < players; id++) w.addPlayer(id);
  w.start();
  Object.assign(w, { stretch: STRETCHES - 1, day: 9, since: 7, leg: Leg.LastNight, distance: BEAST.journey });
  Object.assign(w, { night: true, clock: NIGHT_TICKS - 1, enemies: [] });
  return w;
}
function live(w: World): void {
  for (const p of w.players.values()) Object.assign(p, { hp: 100, downed: false });
  Object.assign(w, { food: 50 });
  w.events.length = 0;
  w.step();
}
const her = (w: World): Enemy | undefined => w.enemies.find(({ kind }) => kind === EnemyKind.LastQueen);
/** Without what has sprouted for her, which would wake up in the middle of what is being counted. */
function clear(w: World): void {
  for (const plot of w.plots) plot.stage = Stage.Empty;
  w.enemies = w.enemies.filter(({ kind }) => kind === EnemyKind.LastQueen);
}
/** As far as there is from her way. */
function asideOf({ x, y, dx, dy }: Enemy): { x: number; y: number } {
  const room = (spot: { x: number; y: number }): number =>
    Math.min(...[0, 0.5, 1].map((t) => Math.hypot(x + (dx - x) * t - spot.x, y + (dy - y) * t - spot.y)));
  const spots = [-240, 0, 240].flatMap((x) => [-120, 0, 120].map((y) => ({ x, y })));
  return spots.reduce((best, spot) => (room(spot) > room(best) ? spot : best));
}
function back(w = ending()): { w: World; queen: Enemy } {
  while (!her(w)) live(w);
  const queen = her(w)!;
  while (queen.state === 'climb') live(w);
  return { w, queen };
}

it('lo que un jefe llamó al suelo se va con su noche; lo que alguien ha lanzado y lo que aún vuela, no', () => {
  const w = ending();
  const shots = [
    { kind: Shot.Swell, owner: NO_OWNER },
    { kind: Shot.Lava, owner: NO_OWNER },
    { kind: Shot.Bomb, owner: 0 },
    { kind: Shot.Spit, owner: NO_OWNER },
  ];
  for (const shot of shots) w.launch({ ...shot, x: 250, y: 100, vx: 0, vy: 0, life: 60, damage: 0, hits: 1 });
  live(w);
  expect(w.leg).toBe(Leg.Return);
  expect(w.projectiles.map(({ kind }) => kind)).toEqual([Shot.Bomb, Shot.Spit]);
});

it('la que vuelve tiene más vida con cada jugador, y con cada uno que se va tiene menos', () => {
  for (const difficulty of [Difficulty.Normal, Difficulty.Hard]) {
    let before = 0;
    for (const players of [1, 2, 3, 4]) {
      const w = ending(Biome.Volcano, players);
      w.difficulty = difficulty;
      const { queen } = back(w);
      expect(queen.maxHp, `con ${players}, dificultad ${difficulty}`).toBeGreaterThan(before);
      before = queen.maxHp;
      if (players > 1) w.setAbsent(players - 1, true);
      expect(queen.maxHp).toBeLessThanOrEqual(before);
      for (let i = 0; i < sec(1); i++) live(w);
      expect(queen.maxHp / before).toBeLessThanOrEqual(1);
    }
  }
});

describe('el último amanecer es falso', () => {
  it('la luz entra y se lleva a quien queda, la bestia respira, y la partida sigue de noche', () => {
    const w = ending();
    w.beastHp = 100;
    for (const x of [-200, 0, 200]) w.spawnEnemy(EnemyKind.Tick, x, 90);
    const killed: number[] = [];
    for (let i = 0; i < LAST_NIGHT.returns - 1; i++) {
      live(w);
      killed.push(...w.events.filter(({ type }) => type === Ev.Kill).map(({ x }) => Math.sign(x)));
    }
    expect(killed).toEqual([1, expect.any(Number), -1]);
    expect(w).toMatchObject({ leg: Leg.Return, night: true, phase: Phase.Playing, enemies: [] });
    expect(w.beastHp).toBeGreaterThan(160);
  });

  it('y entonces sube ella, por delante de la bestia, y se avisa', () => {
    const w = ending();
    while (!her(w)) live(w);
    expect(her(w)).toMatchObject({ state: 'climb' });
    expect(her(w)!.x).toBeGreaterThan(250);
    expect(w.events).toContainEqual(expect.objectContaining({ type: Ev.Assault, a: EnemyKind.LastQueen }));
    // Nobody else comes over the edge while she is there.
    const kinds = new Set<number>();
    for (let i = 0; i < sec(20); i++) {
      live(w);
      her(w)!.brood = 0;
      her(w)!.hp = her(w)!.maxHp;
      for (const { kind } of w.enemies) kinds.add(kind);
    }
    expect([...kinds]).toEqual([EnemyKind.LastQueen]);
  });

  it.each([Biome.Forest, Biome.Volcano, Biome.Ice])('después de cualquier bioma: %i', (biome) => {
    const w = ending(biome);
    Object.assign(w, { leg: Leg.Pass, night: false, clock: 60 * sec(1) - 1 });
    live(w);
    expect(w.leg).toBe(Leg.LastNight);
    // She does not come twice in the same night.
    expect(w.enemies.some(({ kind }) => kind === EnemyKind.NestQueen)).toBe(false);
    w.enemies = [];
    w.clock = NIGHT_TICKS - 1;
    expect(back(w).queen.maxHp).toBeGreaterThan(0);
  });
});

const ON_THE_GROUND: ReadonlySet<number> = new Set([Shot.Swell, Shot.Lava, Shot.Frost]);
describe('viene después del jefe del bioma, y de él no queda nada', () => {
  it.each([
    ['el Rescoldo', Biome.Volcano, EnemyKind.EmberColossus, ['pour', 'kindle'], [true, false, false]],
    ['el Hambre Blanca', Biome.Ice, EnemyKind.WhiteHunger, ['inhale', 'crave'], [false, true, true]],
  ] as const)('%s', (_, biome, kind, blows, left) => {
    const w = ending(biome);
    Object.assign(w, { leg: Leg.Pass, night: false, clock: 60 * sec(1) - 1, stock: storeOf(6, 6, 6) });
    live(w);
    const boss = w.enemies.find((e) => e.kind === kind)!;
    // It does all that it does to the farm: lava on the ground, plants and store under the ice, and a lantern out.
    for (const plot of w.plots) Object.assign(plot, { stage: Stage.Growing, crop: Crop.Corn, t: 0 });
    for (const state of blows) {
      Object.assign(boss, { state, age: 0, brood: 6, x: 40, y: 40 });
      for (let i = 0; i < sec(4); i++) live(w);
    }
    const isLeft = (): boolean[] => [
      w.projectiles.some(({ kind }) => ON_THE_GROUND.has(kind)),
      w.plots.some(({ frozen }) => frozen),
      w.iced.some((units) => units > 0),
    ];
    w.dimmed = kind === EnemyKind.WhiteHunger ? [0, 1] : [];
    expect(isLeft()).toEqual(left);
    w.killEnemy(boss);
    while (w.leg !== Leg.Return) live(w);
    expect(isLeft()).toEqual([false, false, false]);
    expect(w.dimmed).toEqual([]);
    const { queen } = back(w);
    expect(isLeft()).toEqual([false, false, false]);
    expect(w.enemies.filter((e) => ENEMIES[e.kind].family === 'boss')).toEqual([queen]);
  });
});

describe('quien entra o se va mientras ella está', () => {
  const comes = (w: World): unknown => w.addPlayer(3);
  const leaves = (w: World): void => w.setAbsent(2, true);
  /** Those that have come in half a minute after that change, out of the nests that she had laid or over the edge. */
  function born(change: (w: World) => unknown, nests: number): number {
    const { w } = back(ending(Biome.Volcano, 3));
    clear(w);
    for (let i = 0; i < nests; i++) w.spawnEnemy(EnemyKind.Nest, -120 + 60 * i, 90, true)!.brood = 6;
    change(w);
    const seen = new Set<number>();
    for (let i = 0; i < sec(30); i++) {
      live(w);
      Object.assign(her(w)!, { hp: her(w)!.maxHp, brood: 0 });
      for (const { id, kind } of w.enemies) if (kind !== EnemyKind.LastQueen && kind !== EnemyKind.Nest) seen.add(id);
      w.enemies = w.enemies.filter(({ kind }) => kind === EnemyKind.LastQueen || kind === EnemyKind.Nest);
    }
    return seen.size;
  }

  it('no trae a nadie: esa noche ya había acabado', () => {
    expect(born(comes, 0)).toBe(0);
    expect(
      born((w) => {
        leaves(w);
        w.setAbsent(2, false);
      }, 0),
    ).toBe(0);
    // Somebody that was already away when the light came in.
    const w = ending(Biome.Volcano, 3);
    leaves(w);
    back(w);
    clear(w);
    w.setAbsent(2, false);
    for (let i = 0; i < sec(10); i++) live(w);
    expect(w.enemies.filter(({ kind }) => ![EnemyKind.LastQueen, EnemyKind.Nest].includes(kind as never))).toEqual([]);
  });

  it('no deja vacías las puestas', () => {
    const all = born(() => {}, 3);
    expect(all).toBeGreaterThan(3);
    expect(born(leaves, 3)).toBe(all);
  });
});

describe('la Reina que vuelve', () => {
  it('se gana el viaje cuando cae, y no antes', () => {
    const { w, queen } = back();
    Object.assign(queen, { brood: LAST_REIGN.steps.length, state: 'run', hp: 1 });
    expect(w.phase).toBe(Phase.Playing);
    w.hurtEnemy(queen, 50, 1, 0, 0, 0);
    live(w);
    live(w);
    expect(w).toMatchObject({ phase: Phase.Won, night: false });
  });

  it('tiene las tres fases más juntas: anida tras esconderse una vez, y luego se le rompe el vestido', () => {
    const { w, queen } = back();
    const did: string[] = [];
    for (let i = 0; i < 2; i++) {
      w.hurtEnemy(queen, 1e6, 1, 0, 0, 0);
      did.push(queen.state);
      while (ENDS.has(queen.state)) live(w);
    }
    expect(did).toEqual(['dive', 'shed']);
    expect(queen).toMatchObject({ brood: LAST_REIGN.steps.length });
  });

  it('embiste dos veces seguidas antes de quedarse clavada', () => {
    const { w, queen } = back();
    Object.assign(queen, { brood: LAST_REIGN.steps.length, state: 'run', cooldown: 0, x: -150, y: 0 });
    Object.assign(w.players.get(0)!.mover, { x: 100, y: 0 });
    const did: string[] = [];
    for (let i = 0; i < sec(12) && did.at(-1) !== 'stuck'; i++) {
      // Whoever she goes for steps aside each time, to the other side.
      if (queen.state === 'charge')
        Object.assign(w.players.get(0)!.mover, { x: 0, y: queen.brood === LAST_REIGN.steps.length ? 140 : -140 });
      live(w);
      if (did.at(-1) !== queen.state) did.push(queen.state);
    }
    expect(did.filter((state) => state !== 'run')).toEqual(['aim', 'charge', 'aim', 'charge', 'stuck']);
  });

  it('hace brotar todos los bancales vacíos, de todo, y lo que ya había sigue', () => {
    const crops = new Set<number>();
    for (const players of [1, 2, 3, 4]) {
      const w = ending(Biome.Volcano, players);
      // Their beds are already open.
      w.clock -= 2;
      live(w);
      Object.assign(w.plots[0], { stage: Stage.Restless, crop: Crop.Chili, t: 5 });
      Object.assign(w.plots[1], { stage: Stage.Growing, crop: Crop.Pumpkin, t: 1 });
      while (w.leg !== Leg.Return) live(w);
      expect(w.plots[0]).toMatchObject({ stage: Stage.Restless, crop: Crop.Chili });
      expect(w.plots[1].crop).toBe(Crop.Pumpkin);
      expect(w.plots.slice(1).every(({ stage }) => stage === Stage.Growing)).toBe(true);
      for (const { crop } of w.plots.slice(2)) crops.add(crop);
    }
    expect(crops.size).toBe(3);
  });

  it('a lo que ya crecía no se le quita nada de lo que llevaba', () => {
    const w = ending(Biome.Ice, 4),
      last = w.plots.length - 1,
      { grow } = CROPS[Crop.Corn];
    Object.assign(w.plots[last], { stage: Stage.Growing, crop: Crop.Corn, t: grow - sec(3) });
    w.clock -= 2;
    while (w.leg !== Leg.Return) live(w);
    expect(w.plots[last]).toMatchObject({ stage: Stage.Growing, crop: Crop.Corn });
    expect(w.plots[last].t).toBeGreaterThanOrEqual(grow - sec(3));
  });

  it('maduran del corazón hacia fuera y nunca todos a la vez, con uno solo más despacio que con cuatro', () => {
    const all = [1, 4].map((players) => {
      const w = ending(Biome.Ice, players);
      w.clock -= 2;
      while (w.leg !== Leg.Return) live(w);
      return w.plots.map(({ crop, t }, i) => ({
        far: Math.hypot(PLOTS[i].x, PLOTS[i].y),
        ripens: CROPS[crop].grow - t,
      }));
    });
    for (const plots of all) {
      const first = plots.toSorted((a, b) => a.far - b.far)[0];
      expect(first.ripens).toBeCloseTo(LAST_NIGHT.sprouts, -1);
      expect(Math.min(...plots.map(({ ripens }) => ripens))).toBeCloseTo(first.ripens);
    }
    // Of those that somebody alone has, how many get ripe in the same two seconds, at most.
    const ends = all[0].map(({ ripens }) => ripens);
    expect(
      Math.max(...ends.map((end) => ends.filter((other) => other >= end && other < end + sec(2)).length)),
    ).toBeLessThan(6);
    const lasts = all.map((plots) => Math.max(...plots.map(({ ripens }) => ripens)));
    expect(lasts[0]).toBeGreaterThan(lasts[1]);
  });

  it('lo sembrado y sin regar brota tal como se sembró, con su abono', () => {
    const w = ending();
    for (const [i, crop] of [Crop.Pumpkin, Crop.Chili, Crop.Corn].entries())
      Object.assign(w.plots[i], { stage: Stage.Dry, crop, t: 0, compost: true, wild: false });
    while (w.leg !== Leg.Return) live(w);
    for (const [i, crop] of [Crop.Pumpkin, Crop.Chili, Crop.Corn].entries())
      expect(w.plots[i]).toMatchObject({ stage: Stage.Growing, crop, compost: true, wild: false });
  });

  it('el reloj no acaba hasta que pierde la paciencia, que es cuando sus mordiscos empiezan a crecer', () => {
    const clock = (overtime: number): number => {
      const { w } = back();
      Object.assign(w, { clock: NIGHT_TICKS, overtime });
      return decodeSnapshot(encodeSnapshot(w)).clock;
    };
    expect(clock(LAST_REIGN.patience - 1)).toBeLessThan(1);
    expect(clock(LAST_REIGN.patience)).toBe(1);
  });

  it('trae el bosque: las plantas crecen y maduran como en él, sea cual sea el último bioma', () => {
    const paces = (w: World): number[] => {
      Object.assign(w, { food: 40, content: false });
      for (const [i, stage] of [Stage.Growing, Stage.Ripe].entries())
        Object.assign(w.plots[i], {
          stage,
          crop: Crop.Corn,
          t: 0,
          patience: 1,
          compost: false,
          wild: false,
          frozen: false,
        });
      w.step();
      return [w.plots[0].t, w.plots[1].t];
    };
    const { grow, ripe } = BIOMES[Biome.Volcano];
    const last = ending(Biome.Volcano);
    last.clock = 0;
    expect(paces(last)).toEqual([1 / grow, 1 / ripe]);
    for (const biome of [Biome.Volcano, Biome.Ice]) expect(paces(back(ending(biome)).w)).toEqual([1, 1]);
  });

  it('una planta despierta la para aunque le quede otra embestida, y clavada las dos vuelven a contar', () => {
    const { w, queen } = back();
    clear(w);
    const steps = LAST_REIGN.steps.length;
    const charges = (brood: number): void =>
      void Object.assign(queen, {
        state: 'charge',
        age: 0,
        brood,
        x: -120,
        y: 0,
        dx: 120,
        dy: 0,
        hp: queen.maxHp * 0.4,
      });
    charges(steps);
    awakened(w, -60, 0);
    while (queen.state === 'charge') live(w);
    expect(queen.state).toBe('stuck');
    clear(w);
    charges(steps + 1);
    Object.assign(w.players.get(0)!.mover, { x: 0, y: 130 });
    const did: string[] = [];
    for (let i = 0; i < sec(20) && did.filter((state) => state === 'stuck').length < 2; i++) {
      clear(w);
      live(w);
      if (queen.state === 'charge') Object.assign(w.players.get(0)!.mover, asideOf(queen));
      if (did.at(-1) !== queen.state) did.push(queen.state);
    }
    expect(did.filter((state) => state === 'charge' || state === 'stuck')).toEqual([
      'charge',
      'stuck',
      'charge',
      'charge',
      'stuck',
    ]);
  });

  it('lo que quedaba por venir esa noche ya no viene', () => {
    const w = ending();
    w['wave'].budget = 200;
    const kinds = new Set<number>();
    while (!her(w)) live(w);
    for (let i = 0; i < sec(5); i++) {
      live(w);
      for (const { kind } of w.enemies) kinds.add(kind);
    }
    expect([...kinds]).toEqual([EnemyKind.LastQueen]);
  });

  it('ni su vida ni su paciencia llevan lo que endurece a los demás jefes en la última etapa', () => {
    const { w } = back();
    w.difficulty = Difficulty.Hard;
    const lives = [STRETCHES - 2, STRETCHES - 1].map((stretch) => {
      w.stretch = stretch;
      return w.spawnEnemy(EnemyKind.LastQueen, 0, 0, true)!.maxHp;
    });
    expect(lives[1]).toBeCloseTo(lives[0]);
    Object.assign(w, { clock: NIGHT_TICKS, overtime: 0 });
    for (let i = 0; i < 10; i++) live(w);
    expect(w.overtime).toBe(10);
  });

  it('mientras tiene paciencia sigue comiendo, aunque haya pasado lo que dura una noche', () => {
    const { w, queen } = back();
    clear(w);
    Object.assign(w, { clock: NIGHT_TICKS, overtime: 0 });
    Object.assign(queen, { x: PLOTS[0].x, y: PLOTS[0].y - QUEEN.behind, state: 'walk', cooldown: sec(9) });
    Object.assign(w.plots[0], { stage: Stage.Ripe, crop: Crop.Corn, t: 0 });
    const did = new Set<string>();
    for (let i = 0; i < sec(4); i++) {
      live(w);
      did.add(queen.state);
    }
    expect([...did]).toEqual(expect.arrayContaining(['eat', 'swallow']));
  });

  it('come más allá de lo que dura una noche, pero no para siempre', () => {
    const { w, queen } = back();
    clear(w);
    Object.assign(w, { clock: NIGHT_TICKS, overtime: 0 });
    Object.assign(queen, { x: 0, y: -40, hp: queen.maxHp });
    const bites: number[] = [];
    for (let i = 0; i < LAST_REIGN.patience + sec(40); i++) {
      w.beastHp = BEAST.hp;
      queen.hp = queen.maxHp;
      live(w);
      for (const { type, a } of w.events) if (type === Ev.HeartHurt) bites.push(a);
    }
    expect(bites[0]).toBe(LAST_REIGN.bite);
    expect(bites.at(-1)).toBeGreaterThan(LAST_REIGN.bite * 2);
  });
});
const ENDS: ReadonlySet<string> = new Set(['dive', 'climb', 'shed']);

it('la que vuelve se enfurece al mismo paso con cualquier equipo: su paciencia es suya', () => {
  for (const players of [1, 2, 4]) {
    const { w } = back(ending(Biome.Volcano, players));
    Object.assign(w, { clock: NIGHT_TICKS, overtime: 0 });
    for (let i = 0; i < 10; i++) live(w);
    expect(w.overtime).toBe(10);
  }
});
