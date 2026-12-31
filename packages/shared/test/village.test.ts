import { describe, expect, it } from 'vitest';
import {
  ARENA_RX,
  ARENA_RY,
  BARN,
  BARN_MOST,
  BEAST,
  BUILDINGS,
  Biome,
  Boon,
  Btn,
  Building,
  Crop,
  DAY_TICKS,
  Ev,
  GameHost,
  Leg,
  NIGHT_TICKS,
  PLAYER,
  Phase,
  RELICS_MOST,
  RUINS,
  STOP,
  STRETCHES,
  Stage,
  computeShell,
  decodeSnapshot,
  handOver,
  isVillage,
  sec,
  wanted,
  withRelic,
  worksOf,
  type BoonId,
  type CropKind,
  type RunState,
  type Village,
  type World,
  storeOf,
} from '../src/index.ts';
import { endStop } from './stop.ts';
import type { Point } from './ground.ts';

const { Granary } = Building;
const DOOR = BUILDINGS[Granary].at;
const LEVELS = BUILDINGS[Granary].levels;
const { Corn, Chili, Pumpkin } = Crop;
const needs = (level: number, crop: CropKind): number => LEVELS[level].needs[crop] ?? 0;
/** All that a level asks for, one unit after another. */
const unitsOf = (level: number): CropKind[] =>
  ([Corn, Chili, Pumpkin] as const).flatMap((crop) => Array.from({ length: needs(level, crop) }, () => crop));

function sail(players = 1): GameHost {
  const host = new GameHost(1, () => 7);
  for (let i = 0; i < players; i++) host.join();
  host.command(0, { t: 'start' });
  host.step();
  return host;
}
/** Whoever is in that seat. */
function seat(host: GameHost, id = 0) {
  const p = host.world.players.get(id);
  if (!p) throw new Error(`nobody is in seat ${id}`);
  return p;
}
/** What each player is told in the next step. */
const told = (host: GameHost) => [...(host.step() ?? new Map<number, never>()).values()];
const runOf = (host: GameHost): (RunState | null)[] => told(host).map(({ run }) => run);

/** The last night of the first stretch is over, and nothing comes down with the beast. */
function goDown(players = 1): GameHost {
  const host = sail(players);
  Object.assign(host.world, { leg: Leg.LastNight, night: true, clock: NIGHT_TICKS - 1, enemies: [], food: 60 });
  host.step();
  return host;
}
/** The beast has just lain down, and there is nothing to vote. */
function arrive(players = 1): GameHost {
  const host = goDown(players);
  Object.assign(host.world, { clock: STOP.arrives - 1, choice: [] });
  host.step();
  return host;
}
/** Ends a journey that was lost, and starts another one. */
function again(host: GameHost): World {
  host.world.phase = Phase.Lost;
  host.command(0, { t: 'restart' });
  return host.world;
}
function hold(host: GameHost, id: number, crop: CropKind): void {
  host.input(id, { seq: host.world.tick + 1, mx: 0, my: 0, ax: 0, ay: 0, buttons: Btn.Interact, crop });
}
/** That player presses the key there, with that crop in their hand, and time goes by until they can do it again. */
function press(host: GameHost, id: number, crop: CropKind = Corn, at: Point = DOOR): void {
  Object.assign(seat(host, id).mover, at);
  hold(host, id, crop);
  for (let i = 0; i < PLAYER.interactCooldown; i++) host.step();
}

describe('the way to the village', () => {
  it('starts when a last night ends: the beast goes down to it, and lies down beside it until another day starts', () => {
    const host = goDown();
    const w = host.world;
    expect(w).toMatchObject({ stretch: 0, leg: Leg.Descent, night: false, day: 1, distance: 0, phase: Phase.Playing });
    expect(w.walkSpeed()).toBe(0);
    let ticks = 0;
    const during = (leg: Leg): void => {
      for (; w.leg === leg; ticks++) {
        w.food = 60;
        host.step();
      }
    };
    during(Leg.Descent);
    expect([w.leg, w.clock]).toEqual([Leg.Village, STOP.arrives]);
    during(Leg.Village);
    expect(ticks).toBe(DAY_TICKS);
    expect(w).toMatchObject({ stretch: 1, leg: Leg.Road, night: false, day: 2, since: 2 });
  });

  it('nobody comes there, whoever comes in or goes: the nests are of the first day of the stretch', () => {
    const host = arrive(2);
    const w = host.world;
    host.join();
    host.leave(1);
    for (let i = 0; i < sec(20); i++) host.step();
    expect(w.enemies).toEqual([]);
    endStop(w);
    host.step();
    expect(w.enemies).toHaveLength(2);
  });

  it('is not there after the last stretch, but the relic is kept', () => {
    const host = sail();
    const w = host.world;
    Object.assign(w, { stretch: STRETCHES - 1, leg: Leg.Return, night: true, clock: NIGHT_TICKS - 1, enemies: [] });
    host.step();
    expect(w).toMatchObject({ phase: Phase.Won, village: { relics: [w.biome] } });
  });
});

describe('handing over', () => {
  it('the relic goes first, and then one unit of the crop in their hand, which leaves the store', () => {
    const host = arrive();
    const w = host.world;
    w.stock = storeOf(2, 1, 0);
    press(host, 0, Chili);
    expect(w.stock).toEqual(storeOf(2, 1, 0));
    expect(w.village).toMatchObject({ relics: [], works: { [Granary]: { level: 0, given: [], relic: true } } });
    press(host, 0, Chili);
    press(host, 0, Chili);
    press(host, 0, Pumpkin);
    expect(w.stock).toEqual(storeOf(2, 0, 0));
    expect(worksOf(w.village, Granary).given).toEqual([0, 1]);
  });

  it('takes no more of a crop than the level needs, nor anything where there is nothing to rebuild yet', () => {
    const host = arrive();
    const w = host.world;
    w.stock = storeOf(9, 1, 0);
    for (let i = 0; i < 8; i++) press(host, 0);
    expect(w.stock[Corn]).toBe(9 - needs(0, Corn));
    for (const { at, levels } of Object.values(BUILDINGS)) {
      if (levels.length > 0) continue;
      const { village } = w;
      press(host, 0, Chili, at);
      expect([w.village, w.stock[Chili]]).toEqual([village, 1]);
    }
  });

  it('a second relic waits for the next level, and the first one goes before any crop', () => {
    const two = withRelic(withRelic(RUINS, Biome.Forest), Biome.Ice);
    expect(wanted(two, Granary, Corn)).toBe('relic');
    const one = handOver(two, Granary, null);
    expect(one.relics).toEqual([Biome.Ice]);
    expect(wanted(one, Granary, Corn)).toBe('crop');
    expect(wanted(RUINS, Granary, Corn)).toBe('crop');
    expect([0, 1, 2].map((level) => [Corn, Chili, Pumpkin].map((crop) => needs(level, crop)))).toEqual([
      [3, 2, 1],
      [6, 3, 2],
      [9, 5, 3],
    ]);
  });

  it('what was done in another building stays as it was', () => {
    const inn = { level: 0, given: [1], relic: false };
    const before: Village = { ...RUINS, works: { [Building.Inn]: inn } };
    expect(handOver(before, Granary, Corn).works).toEqual({
      [Building.Inn]: inn,
      [Granary]: { level: 0, given: [1], relic: false },
    });
  });

  it('nothing while the beast is still on its way', () => {
    const host = goDown();
    const w = host.world;
    w.stock = storeOf(3, 0, 0);
    press(host, 0);
    expect(w.village.works).toEqual({});
  });

  it('a level is finished with the relic and all the crops, by several players and in any order', () => {
    const host = arrive(3);
    const w = host.world;
    Object.assign(w, { village: RUINS, stock: storeOf(10, 5, 5) });
    unitsOf(0).forEach((crop, i) => press(host, i % 3, crop));
    expect(w.shell().barn).toBe(BARN);
    expect(worksOf(w.village, Granary).level).toBe(0);
    w.village = withRelic(w.village, Biome.Ice);
    Object.assign(seat(host, 2).mover, DOOR);
    hold(host, 2, Corn);
    for (const { snapshot } of told(host))
      expect(decodeSnapshot(snapshot).events).toEqual([
        expect.objectContaining({ type: Ev.Relic, a: Biome.Ice }),
        expect.objectContaining({ type: Ev.Built, a: Granary }),
      ]);
    expect(w.village).toEqual({ v: 1, relics: [], works: { [Granary]: { level: 1, given: [], relic: false } } });
    expect(w.shell().barn).toBe(BARN + 1);
  });

  it('the store grows with each level, up to the most it can have', () => {
    let village = RUINS;
    LEVELS.forEach((_, level) => {
      village = handOver(withRelic(village, Biome.Forest), Granary, null);
      for (const crop of unitsOf(level)) village = handOver(village, Granary, crop);
      expect(computeShell([], village).barn).toBe(BARN + level + 1);
    });
    expect(wanted(withRelic(village, Biome.Forest), Granary, Corn)).toBeNull();
    const boons: BoonId[] = [Boon.DeepBarn, Boon.DeepBarn];
    expect(computeShell(boons, village).barn).toBe(BARN_MOST);
    // Asking with another village does not remember this one.
    expect(computeShell(boons, RUINS).barn).toBeLessThan(BARN_MOST);
  });
});

describe('when the beast goes on', () => {
  const ready = (host: GameHost, ...ids: number[]): void => {
    for (const id of ids) host.command(id, { t: 'ready', ready: true });
  };
  /** Ticks of the day that are left after another step. */
  const left = (host: GameHost): number => {
    host.step();
    return DAY_TICKS - host.world.clock;
  };

  it('a moment after everybody is ready, and later if only most of them are', () => {
    const host = arrive(4);
    ready(host, 0, 1);
    expect(left(host)).toBeGreaterThan(sec(40));
    ready(host, 2);
    expect(left(host)).toBe(STOP.most);
    ready(host, 3);
    expect(left(host)).toBe(STOP.all);
  });

  it('whoever thinks better of it stops it, until it gets up: the day goes on as if nobody had said anything', () => {
    const host = arrive();
    const { clock } = host.world;
    ready(host, 0);
    for (let i = 0; i < 20; i++) host.step();
    expect(left(host)).toBe(STOP.all - 20);
    host.command(0, { t: 'ready', ready: false });
    expect(left(host)).toBe(DAY_TICKS - clock - 22);
    // And if they say it again, it starts again.
    ready(host, 0);
    expect(left(host)).toBe(STOP.all);
    for (let i = 0; i < STOP.all; i++) host.step();
    expect(host.world).toMatchObject({ leg: Leg.Road, hurry: { most: 0, all: 0, jumped: 0 } });
    // The next one starts from nothing.
    expect(left(host)).toBeGreaterThan(sec(50));
  });

  it('one that says yes and no does not keep there the rest, who are most of them', () => {
    const host = arrive(4);
    ready(host, 0, 1, 2);
    let ticks = 0;
    for (; host.world.leg === Leg.Village && ticks < sec(30); ticks++) {
      host.command(3, { t: 'ready', ready: ticks % 40 < 20 });
      host.step();
    }
    expect(ticks).toBeLessThanOrEqual(STOP.most + 1);
  });

  it('close to nightfall, whoever is ready does not make the day longer', () => {
    const host = arrive(2);
    host.world.clock = DAY_TICKS - sec(2);
    ready(host, 0, 1);
    expect(left(host)).toBe(sec(2) - 1);
  });

  it('never later than at nightfall, whatever they do', () => {
    const host = arrive(2);
    const w = host.world;
    let ticks = w.clock;
    for (; w.leg === Leg.Village && ticks < 2 * DAY_TICKS; ticks++) {
      const [id] = w.players.keys();
      host.command(id, { t: 'ready', ready: false });
      if (ticks % 50 === 0) host.leave(1);
      if (ticks % 50 === 9) host.join();
      if (ticks % 70 === 0) host.setAbsent(0, true);
      if (ticks % 70 === 10) host.setAbsent(0, false);
      if (ticks % 5 === 0) press(host, 0);
      w.food = 60;
      host.step();
    }
    expect(w.leg).toBe(Leg.Road);
    expect(ticks).toBeLessThanOrEqual(DAY_TICKS);
  });

  it('without waiting for whoever is absent, who does not count as ready either', () => {
    const host = arrive(3);
    host.setAbsent(2, true);
    ready(host, 0);
    expect(left(host)).toBeGreaterThan(sec(40));
    ready(host, 1);
    expect(left(host)).toBe(STOP.all);

    const other = arrive(3);
    ready(other, 0, 1);
    other.setAbsent(0, true);
    expect(left(other)).toBeGreaterThan(sec(40));
    // They were ready before they went, and still are.
    other.reconnect(0);
    other.setAbsent(0, false);
    expect(left(other)).toBe(STOP.most);
  });

  it('not while everybody is away: the day waits for them, and goes on as it was', () => {
    const host = arrive(2);
    const { clock } = host.world;
    for (const id of [0, 1]) host.setAbsent(id, true);
    for (let i = 0; i < DAY_TICKS; i++) host.step();
    expect(host.world).toMatchObject({ leg: Leg.Village, clock });
    host.reconnect(0);
    host.setAbsent(0, false);
    expect(left(host)).toBe(DAY_TICKS - clock - 1);
  });

  it('not before it lies down, nor before the team has chosen, and the next time they start again', () => {
    const host = goDown();
    const w = host.world;
    ready(host, 0);
    expect(seat(host).ready).toBe(false);
    w.clock = STOP.arrives;
    host.step();
    expect(w.choice).not.toEqual([]);
    ready(host, 0);
    expect(left(host)).toBeGreaterThan(sec(40));
    host.command(0, { t: 'boon', boon: w.choice[0] });
    host.step();
    expect(left(host)).toBeLessThanOrEqual(STOP.all);
    for (let i = 0; i < STOP.all; i++) host.step();
    expect(w.leg).toBe(Leg.Road);
    expect(seat(host).ready).toBe(false);
  });

  it('whoever is ready can still hand things over, and the beast gets hungry as always', () => {
    const host = arrive(2);
    const w = host.world;
    Object.assign(w, { village: RUINS, stock: storeOf(1, 0, 0) });
    ready(host, 0);
    press(host, 0);
    expect(worksOf(w.village, Granary).given).toEqual([1]);
    const { food } = w;
    for (let i = 0; i < sec(5); i++) host.step();
    expect(w.food).toBeLessThan(food);
  });
});

it('whoever comes in after somebody left at the village stands on the shell, if the beast has gone on', () => {
  const host = arrive(2);
  const w = host.world;
  // At the village they are where the other was.
  Object.assign(seat(host, 1).mover, DOOR);
  w.removePlayer(1);
  expect(w.addPlayer(1).mover).toMatchObject(DOOR);
  Object.assign(seat(host, 1).mover, DOOR);
  w.removePlayer(1);
  endStop(w);
  host.step();
  const { x, y } = w.addPlayer(1).mover;
  expect((x / ARENA_RX) ** 2 + (y / ARENA_RY) ** 2).toBeLessThan(1);
});

describe('what the group has rebuilt', () => {
  const SOME: Village = { v: 1, relics: [Biome.Ice], works: { [Granary]: { level: 1, given: [2], relic: true } } };

  it('is told to everybody when it changes, and to whoever comes in halfway', () => {
    const host = arrive(2);
    const w = host.world;
    w.stock = storeOf(3, 0, 0);
    host.step();
    expect(runOf(host)).toEqual([null, null]);
    Object.assign(seat(host).mover, DOOR);
    hold(host, 0, Corn);
    for (const run of runOf(host)) expect(run?.village).toEqual(w.village);
    host.join();
    expect(runOf(host)[2]).toMatchObject({ village: w.village, players: [{}, {}, { ready: false }] });
    host.command(1, { t: 'ready', ready: true });
    for (const run of runOf(host)) expect(run?.players.map(({ ready }) => ready)).toEqual([false, true, false]);
  });

  it('is still there in the next journey of the room, from its start, also after losing', () => {
    const host = arrive();
    host.world.village = SOME;
    const w = again(host);
    expect(w).toMatchObject({ phase: Phase.Playing, stretch: 0, village: SOME });
    expect(w.shell().barn).toBe(BARN + 1);
    expect(again(host).village).toEqual(SOME);
  });

  it('can not change from outside once the game has started', () => {
    const { world } = sail();
    world.setVillage(SOME);
    expect(world.village).toBe(RUINS);
  });

  it('is plain data that can be kept and read again, and what is not one is told apart', () => {
    for (const village of [RUINS, SOME]) {
      const kept = JSON.parse(JSON.stringify(village)) as unknown;
      expect(kept).toEqual(village);
      expect(isVillage(kept)).toBe(true);
    }
    const works = { level: 1, given: [1], relic: false };
    const granary = (one: unknown) => ({ ...RUINS, works: { [Granary]: one } });
    const others: unknown[] = [
      null,
      7,
      {},
      { ...RUINS, v: 2 },
      { ...RUINS, relics: 3 },
      { ...RUINS, relics: [99] },
      { ...RUINS, works: null },
      { ...RUINS, works: 5 },
      { ...RUINS, works: { 77: works } },
      granary(null),
      granary(4),
      granary({ ...works, level: LEVELS.length + 1 }),
      granary({ ...works, level: -1 }),
      granary({ ...works, given: 5 }),
      granary({ ...works, given: [0.5] }),
      granary({ ...works, given: Array.from({ length: 30 }, () => 1) }),
      granary({ ...works, relic: 1 }),
      // As nobody could have left it by playing: nothing would ever finish it, or it would be finished already.
      granary({ level: 0, given: [3, 2, 1], relic: true }),
      granary({ level: 0, given: [4], relic: false }),
      granary({ level: 0, given: [0, 0, 0, 1], relic: false }),
      granary({ level: LEVELS.length, given: [1], relic: false }),
      granary({ level: LEVELS.length, given: [], relic: true }),
      { ...RUINS, works: { [Building.Seedhouse]: { level: 0, given: [1], relic: false } } },
      { ...RUINS, works: [works] },
      { ...RUINS, works: { '': works } },
      { ...RUINS, works: { '0.0': works } },
      { ...RUINS, relics: Array.from({ length: RELICS_MOST + 1 }, () => Biome.Ice) },
      [],
    ];
    expect(others.filter(isVillage)).toEqual([]);
  });
});

it('the relics that nobody hands over are kept, but not without end', () => {
  let village = RUINS;
  for (let i = 0; i < 3 * RELICS_MOST; i++) village = withRelic(village, Biome.Volcano);
  expect(village.relics).toHaveLength(RELICS_MOST);
  expect(isVillage(village)).toBe(true);
});

describe('the farm in the village', () => {
  it('grows as in any other day, there is compost again, and the beast has got some of its life back', () => {
    const host = sail();
    const w = host.world;
    w.boons = [Boon.Compost];
    Object.assign(w, { leg: Leg.LastNight, night: true, clock: NIGHT_TICKS - 1, enemies: [] });
    Object.assign(w, { compost: 0, beastHp: 100, food: BEAST.content - 5, content: false });
    w.plots[0] = { stage: Stage.Growing, crop: Corn, t: 0, patience: 1, compost: false, wild: false, frozen: false };
    host.step();
    expect(w.compost).toBe(w.shell().compost);
    expect(w.compost).toBeGreaterThan(0);
    expect(w.beastHp).toBeCloseTo(100 + (BEAST.hp - 100) * BEAST.rests);
    const { t } = w.plots[0];
    for (let i = 0; i < sec(10); i++) host.step();
    expect(w.plots[0].t - t).toBeCloseTo(sec(10), 0);
  });
});
