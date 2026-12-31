import { describe, expect, it } from 'vitest';
import {
  BEAST,
  BIOMES,
  Biome,
  Boon,
  Crop,
  DAY_TICKS,
  DRAWN,
  Difficulty,
  EnemyKind,
  Ev,
  GameHost,
  LAST_NIGHT,
  Leg,
  NIGHT_TICKS,
  Nest,
  Phase,
  STRETCHES,
  Stage,
  Upgrade,
  World,
  decodeSnapshot,
  isStop,
  nightBudget,
  runState,
  sec,
  type RunState,
  type Snapshot,
  storeOf,
} from '../src/index.ts';
import { endStop } from './stop.ts';

const LAST = STRETCHES - 1;

function sail(players = 1, seed = 7): GameHost {
  const host = new GameHost(1, () => seed);
  for (let i = 0; i < players; i++) host.join();
  host.command(0, { t: 'start' });
  host.step();
  return host;
}
/** The last night of the stretch ends in the next tick. Whoever comes in it is gone, but for `enemies`. */
function outlast(host: GameHost, enemies: World['enemies'] = []): void {
  const w = host.world;
  Object.assign(w, { leg: Leg.LastNight, distance: BEAST.journey, night: true, clock: NIGHT_TICKS - 1, enemies });
}
/** Goes on to the village, and to the next stretch. */
function pass(host: GameHost): void {
  outlast(host);
  host.step();
  // From the last one it does not go anywhere.
  if (!isStop(host.world)) return;
  endStop(host.world);
  host.step();
}
/** What each player is told in the next step. */
function told(host: GameHost): { run: RunState | null; snapshot: Snapshot }[] {
  return [...host.step()!.values()].map(({ run, snapshot }) => ({ run, snapshot: decodeSnapshot(snapshot) }));
}

describe('a journey of three stretches', () => {
  it('goes on over a pass until the last one, where the game is won', () => {
    const host = sail();
    const w = host.world;
    for (let stretch = 0; stretch < STRETCHES; stretch++) {
      expect(w).toMatchObject({ stretch, leg: Leg.Road, phase: Phase.Playing });
      pass(host);
    }
    expect(w).toMatchObject({ stretch: LAST, phase: Phase.Playing, leg: Leg.Return, night: true });
    Object.assign(w, { clock: NIGHT_TICKS - 1, enemies: [] });
    host.step();
    expect(w).toMatchObject({ stretch: LAST, phase: Phase.Won, night: false });
  });

  it('walks through every biome once, first the forest, and each stretch from its start to its end', () => {
    const journeys = Array.from({ length: 30 }, (_, seed) => {
      const host = sail(1, seed);
      const w = host.world;
      expect(w.route).toBe(DRAWN);
      return Array.from({ length: STRETCHES }, () => {
        const { biome } = w;
        for (let day = 0; day < 2; day++) {
          Object.assign(w, { night: true, clock: NIGHT_TICKS - 1, enemies: [] });
          host.step();
          expect(w.biome).toBe(biome);
        }
        pass(host);
        return biome;
      });
    });
    for (const biomes of journeys) {
      expect(biomes[0]).toBe(Biome.Forest);
      expect(new Set(biomes).size).toBe(STRETCHES);
    }
    expect(new Set(journeys.map(String)).size).toBe(2);
  });

  it('tells in each stretch what comes after its pass, so that it has arrived by then, and in the last one, nothing', () => {
    for (const seed of [1, 2, 3, 4]) {
      const host = sail(1, seed);
      for (let stretch = 0; stretch < LAST; stretch++) {
        // First the valley of the village, and there, the land that is beyond.
        for (const goesOn of [outlast, ({ world }: GameHost) => endStop(world)]) {
          const { ahead } = runState(host.world, 0);
          goesOn(host);
          host.step();
          expect(host.world.biome).toBe(ahead);
        }
      }
      expect(runState(host.world, 0).ahead).toBeNull();
    }
  });

  it('starts each one by day, at the beginning of the way, with its own days', () => {
    const host = sail();
    const w = host.world;
    w.day = 3;
    pass(host);
    expect(w).toMatchObject({ day: 4, since: 4, night: false, leg: Leg.Road, overtime: 0 });
    expect(w.distance).toBeLessThan(0.1);
    expect(w.clock).toBeLessThan(2);
  });

  it('keeps all that the team had, and the beast gets some of its life back, never more than it can have', () => {
    const host = sail(2);
    const w = host.world;
    const [p] = w.players.values();
    Object.assign(p, { hp: 40, upgrades: [Upgrade.Patience] });
    const plot = {
      stage: Stage.Growing,
      crop: Crop.Corn,
      t: 10,
      patience: 1,
      compost: false,
      wild: false,
      frozen: false,
    };
    w.plots[2] = { ...plot };
    Object.assign(w, { sap: 4, boons: [Boon.DeepBarn], stock: storeOf(3, 2, 1), beastHp: 100, food: 40, haste: 50 });
    pass(host);
    expect(w).toMatchObject({ sap: 4, boons: [Boon.DeepBarn], stock: storeOf(3, 2, 1), haste: 48 });
    expect(p).toMatchObject({ hp: expect.closeTo(40, 0) as number, upgrades: [Upgrade.Patience] });
    expect(w.plots[2]).toMatchObject({ stage: Stage.Growing, crop: Crop.Corn });
    expect(w.plots[2].t).toBeGreaterThan(10);
    expect(w.food).toBeCloseTo(40, 0);
    expect(w.beastHp).toBeCloseTo(100 + (BEAST.hp - 100) * BEAST.rests);
    w.beastHp = BEAST.hp;
    pass(host);
    expect(w.beastHp).toBe(BEAST.hp);
  });

  it('is lost if the beast dies, in any of them', () => {
    for (let stretch = 0; stretch < STRETCHES; stretch++) {
      const host = sail();
      for (let i = 0; i < stretch; i++) pass(host);
      Object.assign(host.world, { food: 0, beastHp: 0.01, stock: storeOf(0, 0, 0) });
      host.step();
      expect(host.world).toMatchObject({ phase: Phase.Lost, stretch });
      host.command(0, { t: 'restart' });
      const [{ run }] = told(host);
      expect(run).toMatchObject({ stretch: 0, since: 1, biome: Biome.Forest });
      expect(host.world).toMatchObject({ day: 1, leg: Leg.Road, phase: Phase.Playing });
    }
  });

  it('gives the team something to choose after each last night, as after any other, and nothing after the village', () => {
    const host = sail();
    outlast(host);
    host.step();
    expect(host.world.choice).toHaveLength(3);
    host.world.choice = [];
    endStop(host.world);
    host.step();
    expect(host.world).toMatchObject({ stretch: 1, choice: [] });
  });
});

describe('the dawn after a last night that is not the last', () => {
  it('burns whoever was still there, with the light, while the beast already goes down to the village', () => {
    const host = sail();
    const w = host.world;
    outlast(host);
    for (const x of [250, 0, -250]) w.spawnEnemy(EnemyKind.Tick, x, 100);
    w.spawnEnemy(EnemyKind.Corn, 200, -60);
    const { sap } = w;
    host.step();
    const { from, lasts } = LAST_NIGHT.sunrise;
    const died: number[] = [];
    while (w.clock < from + lasts) {
      w.players.get(0)!.hp = 100;
      host.step();
      died.push(3 - w.enemies.filter(({ kind }) => kind === EnemyKind.Tick).length);
    }
    expect(died[from - 2]).toBe(0);
    expect(new Set(died)).toEqual(new Set([0, 1, 2, 3]));
    // They leave what they have, and nobody gets the credit.
    expect(w.enemies).toEqual([]);
    expect(w).toMatchObject({ sap: sap + 1, phase: Phase.Playing });
    expect(w.pickups.filter(({ crop }) => crop === Crop.Corn).length).toBeGreaterThan(0);
    expect(w.players.get(0)!.kills).toBe(0);
  });

  it('burns nobody later that day, nor on the next ones', () => {
    const host = sail();
    const w = host.world;
    outlast(host);
    host.step();
    const survives = (): void => {
      w.enemies = [];
      w.spawnEnemy(EnemyKind.Tick, 280, 0);
      host.step();
      expect(w.enemies).toHaveLength(1);
    };
    w.clock = LAST_NIGHT.sunrise.from + LAST_NIGHT.sunrise.lasts + 1;
    survives();
    endStop(w);
    host.step();
    expect(w.leg).toBe(Leg.Road);
    w.clock = sec(1) + 20;
    survives();
  });

  it('does not tell again whoever fell in the last tick', () => {
    const host = new GameHost(2, () => 7);
    host.join();
    host.command(0, { t: 'start' });
    host.step();
    const w = host.world;
    outlast(host);
    const queen = w.spawnEnemy(EnemyKind.NestQueen, 200, 0)!;
    w.events.length = 0;
    w.killEnemy(queen);
    w.step();
    w.step();
    expect(w.leg).toBe(Leg.Descent);
    expect(w.events.filter(({ type }) => type === Ev.Kill)).toHaveLength(1);
    expect(w.enemies.some(({ kind }) => kind === EnemyKind.NestQueen)).toBe(false);
  });
});

describe('who comes in each stretch', () => {
  /** What there is a moment after the last night falls. */
  function lastNight(stretch: number, seed: number): World {
    const host = sail(1, seed);
    for (let i = 0; i < stretch; i++) pass(host);
    Object.assign(host.world, { leg: Leg.Pass, night: false, clock: DAY_TICKS - 1, enemies: [] });
    host.step();
    return host.world;
  }

  it('the boss of its biome, and where there is none, the assaults alone', () => {
    for (const seed of [1, 2, 3, 4, 5])
      for (let stretch = 0; stretch < STRETCHES; stretch++) {
        const w = lastNight(stretch, seed);
        const bosses = w.enemies.map(({ kind }) => kind).filter((kind) => w.defOf({ kind } as never).family === 'boss');
        const { boss } = BIOMES[w.biome];
        expect(bosses).toEqual(boss === null ? [] : [boss]);
      }
  });

  it('the assaults of each last night come from the first one again', () => {
    const w = lastNight(0, 7);
    const assaults = (): number => {
      let count = 0;
      while (w.clock < sec(20)) {
        Object.assign(w, { beastHp: BEAST.hp, food: 60 });
        w.events.length = 0;
        w.step();
        count += w.events.some(({ type }) => type === Ev.Assault) ? 1 : 0;
        // Nobody clears the shell.
        w.enemies = w.enemies.slice(0, 20);
      }
      return count;
    };
    const first = assaults();
    expect(first).toBeGreaterThan(1);
    Object.assign(w, { clock: NIGHT_TICKS - 1, enemies: [] });
    w.step();
    endStop(w);
    w.step();
    expect(w.stretch).toBe(1);
    Object.assign(w, { leg: Leg.Pass, clock: DAY_TICKS - 1, enemies: [] });
    w.step();
    expect(assaults()).toBe(first);
  });

  it('more of them than in the one before, but in the second one of whoever plays alone in the normal difficulty', () => {
    for (const difficulty of Object.values(Difficulty))
      for (const players of [1, 2, 3, 4])
        for (const day of [1, 2, 3]) {
          const [first, second, last] = Array.from({ length: STRETCHES }, (_, i) =>
            nightBudget(day, players, difficulty, i),
          );
          // Alone, those who are learning have enough with another biome.
          const same = players === 1 && difficulty === Difficulty.Normal;
          expect([Math.sign(second - first), Math.sign(last - second)]).toEqual([same ? 0 : 1, 1]);
        }
  });

  it('those of a night count from the first day of the stretch', () => {
    const host = sail();
    const w = host.world;
    w.day = 3;
    pass(host);
    const inside = w.enemies.filter(({ kind }) => kind === Nest.Nest).reduce((sum, { brood }) => sum + brood, 0);
    expect(inside).toBeCloseTo(0.4 * nightBudget(1, 1, Difficulty.Normal, 1));
  });
});

describe('who learns of it', () => {
  const NEW = { stretch: 1, since: 2 };

  it('everybody, in the message before the snapshot where it happens, and once', () => {
    const host = sail(2);
    outlast(host);
    host.step();
    endStop(host.world);
    for (const { run, snapshot } of told(host)) {
      expect(run).toMatchObject({ ...NEW, biome: host.world.biome });
      expect(snapshot).toMatchObject({ leg: Leg.Road, night: false, day: 2 });
      expect(snapshot.progress).toBeLessThan(0.01);
    }
    for (const { run } of told(host)) expect(run).toBeNull();
  });

  it('whoever comes in, is away or comes back while it changes', () => {
    const host = sail(3);
    host.setAbsent(2, true);
    outlast(host);
    host.step();
    endStop(host.world);
    host.leave(1);
    const before = told(host);
    expect(before.map(({ run }) => run?.stretch)).toEqual([1, 1]);
    expect(host.join(1)).toBe(1);
    host.reconnect(2);
    host.setAbsent(2, false);
    for (const { run, snapshot } of told(host)) {
      expect(run).toMatchObject(NEW);
      expect(run!.players).toHaveLength(3);
      expect(snapshot.leg).toBe(Leg.Road);
    }
    expect(host.world).toMatchObject({ stretch: 1, phase: Phase.Playing });
  });

  it('nobody, while everybody is away: the pass and the village wait for them', () => {
    const host = sail(1);
    const waits = (leg: Leg): void => {
      host.setAbsent(0, true);
      for (let i = 0; i < sec(5); i++) host.step();
      expect(host.world).toMatchObject({ stretch: 0, leg });
      host.setAbsent(0, false);
      host.step();
    };
    outlast(host);
    waits(Leg.LastNight);
    expect(host.world.leg).toBe(Leg.Descent);
    endStop(host.world);
    waits(Leg.Descent);
    expect(host.world.stretch).toBe(1);
  });
});
