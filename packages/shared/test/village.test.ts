import { describe, expect, it } from 'vitest';
import {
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
  HILL,
  Leg,
  NIGHT_TICKS,
  PLAYER,
  Phase,
  RUINS,
  STOP,
  STRETCHES,
  Stage,
  WAY,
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
} from '../src/index.ts';
import { clampToArena, clampToStop } from '../src/movement.ts';
import { endStop } from './stop.ts';
import type { Point } from './ground.ts';
import { wayTo } from './walk.ts';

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
    Object.assign(w, { stretch: STRETCHES - 1, leg: Leg.LastNight, night: true, clock: NIGHT_TICKS - 1, enemies: [] });
    host.step();
    expect(w).toMatchObject({ phase: Phase.Won, village: { relics: [w.biome] } });
  });

  it('leads over the head of the beast, only while it lies there, and whoever was away comes back to the shell', () => {
    const host = goDown();
    const w = host.world,
      me = seat(host).mover;
    const walk = (to: Point, seconds: number): void => {
      for (let i = 0; i < sec(seconds); i++) {
        const next = wayTo(me, to);
        const d = Math.hypot(next.x - me.x, next.y - me.y) || 1;
        const [mx, my] = [((next.x - me.x) / d) * 127, ((next.y - me.y) / d) * 127];
        host.input(0, { seq: w.tick + 1, mx, my, ax: 0, ay: 0, buttons: 0, crop: 0 });
        host.step();
      }
    };
    walk({ x: 400, y: 26 }, 5);
    expect(me.x).toBeLessThan(300);
    Object.assign(w, { clock: STOP.arrives, choice: [], leg: Leg.Village });
    walk(DOOR, 6);
    expect(Math.hypot(me.x - DOOR.x, me.y - DOOR.y)).toBeLessThan(10);
    endStop(w);
    host.step();
    const { x, y } = me;
    clampToArena(me, PLAYER.radius);
    expect(me).toMatchObject({ x, y });
  });

  it('whoever runs into a building stops at the side they came from', () => {
    const { walls } = BUILDINGS[Granary];
    if (!walls) throw new Error('the granary has no walls');
    const { left, right, top, bottom } = walls,
      r = PLAYER.radius;
    const pushed = (x: number, y: number): Point => {
      const p = { x, y };
      clampToStop(p, r);
      return p;
    };
    const y = (top + bottom) / 2;
    expect(pushed(left + 2, y)).toEqual({ x: left - r, y });
    expect(pushed(right - 2, y)).toEqual({ x: right + r, y });
    expect(pushed(DOOR.x, top + 2)).toEqual({ x: DOOR.x, y: top - r });
    expect(pushed(DOOR.x, bottom - 2)).toEqual({ x: DOOR.x, y: bottom + r });
  });

  it('nobody goes through a wall, nor leaves the hill or the way', () => {
    const inside = (x: number, y: number): boolean => {
      const p = { x, y };
      clampToStop(p, PLAYER.radius);
      return Math.hypot(p.x - x, p.y - y) < 1e-9;
    };
    expect(inside(0, 100)).toBe(true);
    expect(inside(DOOR.x, DOOR.y)).toBe(true);
    expect(inside(HILL.x, HILL.y + 120)).toBe(true);
    expect(inside((WAY.from.x + WAY.to.x) / 2, (WAY.from.y + WAY.to.y) / 2)).toBe(true);
    expect(inside(400, 120)).toBe(false);
    const middles = Object.values(BUILDINGS).flatMap(({ walls }) =>
      walls ? [inside((walls.left + walls.right) / 2, (walls.top + walls.bottom) / 2)] : [],
    );
    expect(new Set(middles)).toEqual(new Set([false]));
    // From wherever they are pushed, they end up somewhere they can be.
    for (let i = 0; i < 4000; i++) {
      const p = { x: -400 + ((i * 37) % 1500), y: -300 + ((i * 91) % 600) };
      clampToStop(p, PLAYER.radius);
      const { x, y } = p;
      clampToStop(p, PLAYER.radius);
      expect(Math.hypot(p.x - x, p.y - y)).toBeLessThan(0.02);
    }
  });
});

describe('handing over', () => {
  it('the relic goes first, and then one unit of the crop in their hand, which leaves the store', () => {
    const host = arrive();
    const w = host.world;
    w.stock = [2, 1, 0];
    press(host, 0, Chili);
    expect(w.stock).toEqual([2, 1, 0]);
    expect(w.village).toEqual({ v: 1, relics: [], works: { [Granary]: { level: 0, given: [], relic: true } } });
    press(host, 0, Chili);
    press(host, 0, Chili);
    press(host, 0, Pumpkin);
    expect(w.stock).toEqual([2, 0, 0]);
    expect(worksOf(w.village, Granary).given).toEqual([0, 1]);
  });

  it('takes no more of a crop than the level needs, nor anything where there is nothing to rebuild yet', () => {
    const host = arrive();
    const w = host.world;
    w.stock = [9, 1, 0];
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
    w.stock = [3, 0, 0];
    press(host, 0);
    expect(w.village.works).toEqual({});
  });

  it('a level is finished with the relic and all the crops, by several players and in any order', () => {
    const host = arrive(3);
    const w = host.world;
    Object.assign(w, { village: RUINS, stock: [10, 5, 5] });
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
    // Whoever thinks better of it does not win time.
    host.command(3, { t: 'ready', ready: false });
    expect(left(host)).toBe(STOP.all - 1);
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

  it('at its usual pace if everybody is away, there and on the road', () => {
    const host = arrive(2);
    for (const id of [0, 1]) host.setAbsent(id, true);
    expect(left(host)).toBeGreaterThan(sec(40));
    const other = sail();
    other.setAbsent(0, true);
    expect(left(other)).toBeGreaterThan(sec(40));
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
    Object.assign(w, { village: RUINS, stock: [1, 0, 0] });
    ready(host, 0);
    press(host, 0);
    expect(worksOf(w.village, Granary).given).toEqual([1]);
    const { food } = w;
    for (let i = 0; i < sec(5); i++) host.step();
    expect(w.food).toBeLessThan(food);
  });
});

describe('what the group has rebuilt', () => {
  const SOME: Village = { v: 1, relics: [Biome.Ice], works: { [Granary]: { level: 1, given: [2], relic: true } } };

  it('is told to everybody when it changes, and to whoever comes in halfway', () => {
    const host = arrive(2);
    const w = host.world;
    w.stock = [3, 0, 0];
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
    ];
    expect(others.filter(isVillage)).toEqual([]);
  });
});

describe('the farm in the village', () => {
  it('grows as in any other day, there is compost again, and the beast has got some of its life back', () => {
    const host = sail();
    const w = host.world;
    w.boons = [Boon.Compost];
    Object.assign(w, { leg: Leg.LastNight, night: true, clock: NIGHT_TICKS - 1, enemies: [] });
    Object.assign(w, { compost: 0, beastHp: 100, food: BEAST.content - 5, content: false });
    w.plots[0] = { stage: Stage.Growing, crop: Corn, t: 0, patience: 1, compost: false };
    host.step();
    expect(w.compost).toBe(w.shell().compost);
    expect(w.compost).toBeGreaterThan(0);
    expect(w.beastHp).toBeCloseTo(100 + (BEAST.hp - 100) * BEAST.rests);
    const { t } = w.plots[0];
    for (let i = 0; i < sec(10); i++) host.step();
    expect(w.plots[0].t - t).toBeCloseTo(sec(10), 0);
  });
});
