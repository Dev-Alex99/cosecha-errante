import { describe, expect, it } from 'vitest';
import {
  BEAST,
  Btn,
  Building,
  Difficulty,
  EnemyKind,
  GameHost,
  MAX_PLAYERS,
  PLAYER,
  Phase,
  STRETCHES,
  TICK_RATE,
  mentionsOf,
  readSaved,
  runState,
  savedOf,
  worstOf,
  type Culprit,
  type DayTale,
  type Deeds,
  type Tale,
  type World,
} from '../src/index.ts';
import { StateHash } from '../src/hash.ts';
import { SCENARIOS, buildWorld } from '../src/scenarios.ts';
import { playRun, type RunResult } from './run.ts';
import type { StrategyName } from './strategies.ts';

const sum = (all: readonly number[]): number => all.reduce((one, more) => one + more, 0);
const allOf = ({ days }: Tale, what: 'harvested' | 'saved' | 'awakened' | 'shot' | 'fed' | 'given'): number =>
  sum(days.map((day) => day[what]));
const lifeOf = ({ days }: Tale, ...by: Culprit[]): number =>
  sum(days.flatMap(({ harm }) => harm.filter((one) => by.length === 0 || by.includes(one.by)).map(({ life }) => life)));
const nothing: Deeds = { raised: 0, saved: 0, fed: 0, given: 0, shot: 0, watered: 0, harvested: 0, planted: 0 };
const deeds = (some: Partial<Deeds>): Deeds => ({ ...nothing, ...some });

/** Runs until it ends, and gives what is told. */
function tellEnd(w: World, seconds = 60): Tale {
  for (let i = 0; i < seconds * 30 && w.phase === Phase.Playing; i++) w.step();
  expect(w.phase).toBe(Phase.Lost);
  return runState(w, 0).tale!;
}

describe('what is told of a journey is what the bots measure from outside', () => {
  const games: [players: number, seed: number, who: StrategyName, difficulty: Difficulty][] = [
    [1, 5, 'medio', Difficulty.Normal],
    [1, 6, 'medio', Difficulty.Normal],
    [2, 2, 'aLoMismo', Difficulty.Hard],
    [3, 4, 'adaptativa', Difficulty.Normal],
    [4, 3, 'todoAlPueblo', Difficulty.Normal],
    [4, 8, 'medio', Difficulty.Hard],
  ];
  const played = new Map<string, RunResult>();
  it.each(games)('with %i, seed %i, %s', (players, seed, who, difficulty) => {
    const run = playRun(players, seed, who, true, difficulty);
    const { tale } = run;
    played.set(`${players} ${seed}`, run);
    expect({
      shot: allOf(tale, 'shot'),
      fed: allOf(tale, 'fed'),
      harvested: allOf(tale, 'harvested'),
      saved: allOf(tale, 'saved'),
      awakened: allOf(tale, 'awakened'),
      given: allOf(tale, 'given'),
    }).toEqual({
      shot: sum(run.shot),
      fed: run.meals,
      harvested: run.plants.ripe,
      saved: run.plants.restless,
      awakened: run.awakened,
      given: sum(run.stretches.map(({ given }) => given)),
    });
    expect(tale.ran).toBeCloseTo(run.haste, -0.3);
    expect(Math.abs(tale.healed - run.healed)).toBeLessThanOrEqual(0.5);
    // Each day is rounded by itself, for each culprit.
    const rounding = tale.days.flatMap(({ harm }) => harm).length / 2 + 1;
    expect(Math.abs(lifeOf(tale) - run.suffered)).toBeLessThanOrEqual(rounding);
    // Nobody left, so what each one did adds up to what all of them did.
    for (const deed of ['shot', 'fed', 'given', 'harvested', 'saved'] as const)
      expect(sum(tale.players.map((one) => one.deeds[deed]))).toBe(allOf(tale, deed));
    // Nothing grows that nobody planted.
    expect(sum(tale.players.map((one) => one.deeds.planted))).toBeGreaterThanOrEqual(allOf(tale, 'harvested'));
    // One page for each day, in order, and the last one is that of the end.
    expect(tale.days.map(({ day }) => day)).toEqual(Array.from({ length: run.day }, (_, i) => i + 1));
  });
  it('some of those were won and some were lost', () => {
    expect(new Set([...played.values()].map(({ won }) => won))).toEqual(new Set([true, false]));
    const fell = [...played.values()].flatMap((run) =>
      run.won ? run.tale.days.flatMap((day) => day.fell).length : [],
    );
    expect(new Set(fell)).toEqual(new Set([STRETCHES + 1]));
  });
});

describe('what took most life from the beast', () => {
  const alone = (setUp: (w: World) => void): World =>
    buildWorld({
      seed: 7,
      players: 1,
      setUp: (w) => {
        w.start();
        Object.assign(w, { enemies: [], beastHp: 20 });
        setUp(w);
      },
    });

  it('the bites of the parasites', () => {
    const { days } = tellEnd(buildWorld(SCENARIOS.derrota));
    expect(worstOf({ days })).toMatchObject({ by: 'parasites', day: 3, night: true });
  });
  it('hunger', () => {
    const w = alone((world) => (world.food = 0));
    expect(worstOf(tellEnd(w))).toEqual({ by: 'hunger', life: 20, day: 1, night: false });
  });
  it('the Queen', () => {
    const w = buildWorld(SCENARIOS.reina);
    w.beastHp = 25;
    // Those that come with her would get there first.
    while (w.phase === Phase.Playing && w.tick < 60 * TICK_RATE) {
      w.enemies = w.enemies.filter(({ kind }) => kind === EnemyKind.NestQueen);
      w.step();
    }
    expect(worstOf(tellEnd(w))).toMatchObject({ by: EnemyKind.NestQueen, night: true });
  });
  it('getting up without help', () => {
    const w = alone((world) => {
      world.beastHp = 1;
      Object.assign(world.players.get(0)!, { downed: true, hp: 0, downT: PLAYER.selfReviveTicks - 2 });
    });
    expect(worstOf(tellEnd(w))).toMatchObject({ by: 'alone', life: 1 });
  });
  it('a plant that nobody pulled out', () => {
    const w = alone((world) => {
      world.beastHp = 3;
      world.spawnEnemy(EnemyKind.Corn, 60, 0);
      Object.assign(world.players.get(0)!.mover, { x: -280, y: 0 });
    });
    expect(worstOf(tellEnd(w))).toMatchObject({ by: 'plants', life: 3 });
  });
  it('the sum of all the days says which one, and the hardest of them says when', () => {
    const day = (n: number, ...harm: DayTale['harm']) => ({ day: n, harm }) as DayTale;
    const bite = { by: 'parasites', night: true } as const,
      hunger = { by: 'hunger', night: false } as const;
    const days = [day(1, { ...bite, life: 30 }), day(2, { ...hunger, life: 50 }), day(3, { ...bite, life: 25 })];
    expect(worstOf({ days })).toEqual({ by: 'parasites', life: 55, day: 1, night: true });
    const later = [day(1, { ...bite, life: 10 }), day(2, { ...bite, night: false, life: 40 })];
    expect(worstOf({ days: later })).toEqual({ by: 'parasites', life: 50, day: 2, night: false });
    expect(worstOf({ days: [day(1)] })).toBeNull();
  });
});

describe('when and to whom it is told', () => {
  it('nothing until it ends, and then all of it, also before the first night', () => {
    const host = new GameHost(1, () => 7);
    host.join();
    host.command(0, { t: 'start' });
    expect(runState(host.world, 0).tale).toBeNull();
    host.world.hurtBeast(9999, 'hunger');
    host.step();
    const { tale } = runState(host.world, 0);
    expect(tale!.days).toHaveLength(1);
    expect(tale).toMatchObject({ ran: 0, healed: 0, players: [{ id: 0, deeds: nothing }] });
    expect(allOf(tale!, 'shot') + allOf(tale!, 'fed')).toBe(0);
    expect(worstOf(tale!)).toEqual({ by: 'hunger', life: BEAST.hp, day: 1, night: false });
    // Another one starts from nothing.
    host.command(0, { t: 'restart' });
    expect(host.world.phase).toBe(Phase.Playing);
    expect(host.world.tale()).toMatchObject({ days: [{ day: 1, harm: [] }], ran: 0, healed: 0 });
    expect(host.world.chronicle().before.days).toHaveLength(1);
  });

  it('travels once, also while they play with the sun, and whoever comes back or in later gets the same', () => {
    const host = new GameHost(1, () => 7);
    host.join();
    host.join();
    host.command(0, { t: 'start' });
    const w = host.world;
    w.stock[0] = 9;
    const told = (seconds: number, id = 0): Tale[] => {
      const all: Tale[] = [];
      for (let seq = 1; seq <= seconds * TICK_RATE; seq++) {
        host.input(1, { seq: w.tick + seq, mx: 0, my: 0, ax: 200, ay: 0, buttons: Btn.Use | Btn.Fire, crop: 0 });
        const tale = host.step()?.get(id)?.run?.tale;
        if (tale) all.push(tale);
      }
      return all;
    };
    expect(told(2)).toEqual([]);
    expect(allOf(w.tale(), 'shot')).toBeGreaterThan(0);
    // The light has not got to anybody yet.
    Object.assign(w, { phase: Phase.Won, clock: 0 });
    Object.assign(w.players.get(1)!.mover, { x: -100, y: 0 });
    const last = w.spawnEnemy(EnemyKind.Tick, -60, 0)!;
    last.hp = 1;
    const [tale, ...more] = told(5);
    expect(more).toEqual([]);
    // They did go on shooting while the sun came up, and that is told to nobody.
    expect(last.lastHitBy).toBe(1);
    expect(w.enemies).not.toContain(last);
    expect(w.tale()).toEqual(tale);
    expect(tale.days).toHaveLength(1);
    host.reconnect(1);
    expect(told(1, 1)).toEqual([tale]);
    host.join();
    // It is of those who played it, and it stays so when they leave and somebody else takes their place.
    expect(told(1, 2)).toEqual([tale]);
    host.leave(1);
    const [now] = told(1, 2);
    expect(now).toEqual({ ...tale, players: tale.players.map((one) => ({ ...one, gone: one.id === 1 })) });
    expect(host.join()).toBe(1);
    expect(told(1, 1)).toEqual([now]);
  });

  it('whoever takes the seat of another one has done nothing yet, and what the team did stays', () => {
    const host = new GameHost(1, () => 7);
    for (let i = 0; i < MAX_PLAYERS; i++) host.join();
    host.command(0, { t: 'start' });
    const w = host.world;
    w.stock[0] = 5;
    const { x, y } = w.players.get(1)!.mover;
    w.applyInput(1, { seq: 1, mx: 0, my: 0, ax: x + 50, ay: y, buttons: Btn.Use, crop: 0 });
    const shots = (): number[] => w.tale().players.map((one) => one.deeds.shot);
    expect(shots()).toEqual([0, 1, 0, 0]);
    host.leave(1);
    expect(shots()).toEqual([0, 0, 0]);
    expect(host.join()).toBe(1);
    expect(shots()).toEqual([0, 0, 0, 0]);
    expect(allOf(w.tale(), 'shot')).toBe(1);
  });

  it('whoever helps somebody up is the one who did it', () => {
    const w = buildWorld(SCENARIOS['cuatro-jugadores']);
    const fallen = [...w.players.values()].find((p) => p.downed)!;
    const { x, y } = fallen.mover;
    const [near, far] = [...w.players.values()].filter((p) => p !== fallen);
    Object.assign(near.mover, { x: x + 6, y });
    Object.assign(far.mover, { x: x + 200, y });
    for (let i = 0; i < 10 * TICK_RATE && fallen.downed; i++) {
      w.enemies = [];
      w.step();
    }
    const raised = new Map(w.tale().players.map((one) => [one.id, one.deeds.raised]));
    expect([near, far, fallen].map(({ id }) => raised.get(id))).toEqual([1, 0, 0]);
  });

  it('life and seconds are told whole, and what is kept does not change with what comes later', () => {
    const w = buildWorld(SCENARIOS.granja);
    w.chronicle().hurt(w, 12.4, EnemyKind.Tick);
    const { before } = w.chronicle();
    w.chronicle().built(w, Building.Granary);
    w.chronicle().hurt(w, 5, EnemyKind.Tick);
    expect(before.days.at(-1)).toMatchObject({ built: [], harm: [{ by: 'parasites', life: 12.4 }] });
    expect(w.tale().days.at(-1)).toMatchObject({ built: [Building.Granary], harm: [{ by: 'parasites', life: 17 }] });
  });

  it('is no part of the state of the game', () => {
    const print = (w: World): string => {
      const hash = new StateHash();
      hash.add(w);
      return hash.toString();
    };
    const [one, other] = [buildWorld(SCENARIOS.granja), buildWorld(SCENARIOS.granja)];
    other.chronicle().goOn({ days: [], ran: 90, healed: 12 });
    expect(print(one)).toBe(print(other));
  });
});

describe('a journey that waited for another day', () => {
  const kept = () => {
    const w = buildWorld(SCENARIOS.pueblo);
    w.chronicle().today(w).built.push(Building.Granary);
    w.chronicle().hurt(w, 12.5, EnemyKind.NestQueen);
    w.chronicle().heals(4);
    w.chronicle().runs();
    return { w, saved: JSON.parse(JSON.stringify(savedOf(w))) as Record<string, unknown> };
  };

  it('tells also of the days before', () => {
    const { w, saved } = kept();
    const host = new GameHost(1, () => 99, readSaved(saved));
    host.join(0);
    host.command(0, { t: 'start' });
    expect(host.world.chronicle().before).toEqual(w.chronicle().before);
  });
  it.each(['hunger', 'alone', 'parasites', 'plants', EnemyKind.NestQueen, EnemyKind.LastQueen] as const)(
    'knows that it was %s',
    (by) => {
      const { saved } = kept();
      const { past } = saved.journey as { past: { days: DayTale[] } };
      past.days[0].harm = [{ by, night: true, life: 3 }];
      expect(readSaved(saved)?.journey?.past.days[0].harm).toEqual([{ by, night: true, life: 3 }]);
    },
  );
  it.each(['nobody', EnemyKind.Tick, null])('that blames %s is not one', (by) => {
    const { w, saved } = kept();
    const { past } = saved.journey as { past: { days: { harm: unknown }[] } };
    past.days[0].harm = [{ by, night: true, life: 3 }];
    expect(readSaved(saved)?.journey?.past.days ?? []).not.toContainEqual(
      expect.objectContaining({ day: w.day, harm: past.days[0].harm }),
    );
  });
  it('of before this existed goes on, and tells of the days that are left', () => {
    const { saved } = kept();
    Reflect.deleteProperty(saved.journey as object, 'past');
    const read = readSaved(saved);
    expect(read?.journey?.past).toEqual({ days: [], ran: 0, healed: 0 });
  });
});

describe('something good of each one', () => {
  const team = (...all: Partial<Deeds>[]) => ({
    players: all.map((some, id) => ({ id, deeds: deeds(some), gone: false })),
  });

  it('each one gets what they did more than the others, and no two the same', () => {
    expect(mentionsOf(team({ fed: 30, shot: 9 }, { fed: 28, raised: 1 }, { shot: 10, watered: 3 }))).toEqual([
      { id: 0, deed: 'fed', times: 30 },
      { id: 1, deed: 'raised', times: 1 },
      { id: 2, deed: 'watered', times: 3 },
    ]);
  });
  it('whoever had no time for anything is not said to have done something', () => {
    expect(mentionsOf(team({ fed: 3 }, {}))).toEqual([
      { id: 0, deed: 'fed', times: 3 },
      { id: 1, deed: null, times: 0 },
    ]);
  });
  it('two who only did the same thing: one of them has nothing of their own', () => {
    expect(mentionsOf(team({ fed: 3 }, { fed: 5 })).map(({ deed }) => deed)).toEqual([null, 'fed']);
  });
  it('alone there are none', () => {
    expect(mentionsOf(team({ fed: 3 }))).toEqual([]);
  });
});
