import { describe, expect, it } from 'vitest';
import {
  BEAST,
  DAY_TICKS,
  DT,
  Leg,
  NIGHT_TICKS,
  STOP,
  TICK_RATE,
  World,
  decodeSnapshot,
  encodeSnapshot,
  type Snapshot,
} from '@ce/shared';
import { DOWNHILL, ONWARD } from '../src/entities/pass.ts';
import type { FrameData } from '../src/render/moment.ts';
import { ARRIVED, Way, stepsAt } from '../src/render/way.ts';

/** A beast that nobody bites, seen in every tick. `see` returns the steps it takes in one. */
function walking() {
  const w = new World(1);
  w.addPlayer(0);
  w.start();
  const way = new Way();
  let last: Snapshot | null = null;
  const see = (change: Partial<FrameData> = {}): number => {
    const now = decodeSnapshot(encodeSnapshot(w)),
      { steps } = way;
    way.step({ a: last ?? now, b: now, t: 1, anew: last === null, stretch: w.stretch, ...change }, now, DT);
    last = now;
    return way.steps - steps;
  };
  const live = (seconds: number, looks = true): number[] =>
    Array.from({ length: Math.round(seconds / DT) }, () => {
      Object.assign(w, { food: 60, beastHp: BEAST.hp, enemies: [] });
      w.step();
      return looks ? see() : 0;
    });
  /** The last night is over in the next tick. */
  const atThePass = (): void => {
    Object.assign(w, { leg: Leg.LastNight, distance: BEAST.journey, night: true, clock: NIGHT_TICKS - 1 });
  };
  return { w, way, see, live, atThePass, now: () => decodeSnapshot(encodeSnapshot(w)) };
}
const sum = (all: readonly number[]): number => all.reduce((a, b) => a + b, 0);

describe('al abrirse un paso', () => {
  it('la bestia mira salir el sol, baja poco a poco hasta el pueblo y se queda a su lado', () => {
    const { w, way, see, live, atThePass } = walking();
    atThePass();
    see();
    expect(way.left).toBeCloseTo(0);
    expect(way.opens).toBe(false);
    const stands = live(ONWARD.from - 0.1);
    expect(w).toMatchObject({ stretch: 0, leg: Leg.Descent });
    expect(sum(stands)).toBeCloseTo(0);
    expect(way).toMatchObject({ rests: true, opens: true, stops: true });
    expect(way.toVillage).toBeCloseTo(DOWNHILL.steps);
    const goes = live(STOP.arrives / TICK_RATE - ONWARD.from + 0.3);
    expect(w.leg).toBe(Leg.Village);
    // It never jumps nor goes back.
    expect(Math.min(...goes)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...goes)).toBeLessThan(0.1);
    expect(sum(goes)).toBeCloseTo(DOWNHILL.steps, 1);
    expect(way.toVillage).toBeCloseTo(0);
    expect(sum(live(5))).toBeCloseTo(0);
  });

  it('al dejar el pueblo sigue desde allí, sin saltos', () => {
    const { w, way, see, live, atThePass } = walking();
    atThePass();
    see();
    live(STOP.arrives / TICK_RATE + 1);
    Object.assign(w, { clock: DAY_TICKS - 1 });
    const goes = live(10);
    expect(w.leg).toBe(Leg.Road);
    expect(way.stops).toBe(false);
    expect(Math.min(...goes)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...goes)).toBeLessThan(0.1);
    expect(way.toVillage).toBeCloseTo((-w.distance / BEAST.journey) * (ARRIVED + 1), 1);
  });

  it('las rocas de donde estaba quedan detrás, encendidas, y las del siguiente están delante y apagadas', () => {
    const { w, way, see, live, atThePass } = walking();
    atThePass();
    see();
    live(12);
    expect(way.near).toBeCloseTo(-DOWNHILL.steps);
    expect(way.lit).toBeGreaterThan(10);
    Object.assign(w, { clock: DAY_TICKS - 1 });
    live(0.1);
    w.distance = BEAST.journey * 0.9;
    live(0.1);
    expect(way.near).toBeGreaterThan(10);
    expect(way.lit).toBe(0);
  });

  it('quien no miraba, o entra después, la encuentra ya en el pueblo y sin sol que ver', () => {
    const away = walking();
    away.atThePass();
    away.see();
    away.live(20, false);
    away.see();
    const late = walking();
    late.atThePass();
    late.live(20, false);
    late.see();
    for (const { w, way } of [away, late]) {
      expect(w.leg).toBe(Leg.Village);
      expect(way).toMatchObject({ rests: false, opens: false, stops: true });
      expect(way.toVillage).toBeCloseTo(0);
    }
  });

  it('otra partida empieza sin pasos detrás', () => {
    const { w, way, see, live, atThePass } = walking();
    atThePass();
    see();
    live(3);
    Object.assign(w, { stretch: 0, distance: 0, leg: Leg.Road });
    see({ anew: true });
    expect(way).toMatchObject({ rests: false, lit: 0, stops: false });
    expect(way.near).toBeGreaterThan(100);
  });
});

it('tras el último, con la travesía ganada, mira el sol y sigue su camino', () => {
  const { w, way, see, live, atThePass } = walking();
  w.stretch = 2;
  atThePass();
  w.leg = Leg.Return;
  see();
  expect(way.lit).toBe(0);
  live(ONWARD.from - 0.1);
  expect(way).toMatchObject({ rests: true });
  expect(way.left).toBeCloseTo(0);
  const [first, second] = [sum(live(0.5)), sum(live(0.5))];
  expect(first).toBeGreaterThan(0);
  expect(second).toBeGreaterThan(first);
  expect(way.left).toBeLessThan(0);
  expect(way.near).toBe(way.left);
  expect(way.lit).toBeGreaterThan(ONWARD.from);
  // Nothing of it is left in the next one.
  const other = walking();
  way.step({ a: other.now(), b: other.now(), t: 1, anew: true, stretch: 0 }, other.now(), DT);
  expect(way).toMatchObject({ rests: false, opens: false, lit: 0 });
  expect(way.left).toBeCloseTo(ARRIVED, 0);
  expect(way.steps).toBeLessThan(1);
});

it('hasta que la pantalla llega al amanecer, la bestia sigue donde estaba', () => {
  const now = walking().now();
  const [a, b] = [
    { ...now, tick: 0, progress: 1 },
    { ...now, tick: 3, progress: 0 },
  ];
  expect(stepsAt({ a, b, t: 0.5 })).toBeCloseTo(ARRIVED);
  expect(stepsAt({ a, b, t: 1 })).toBeCloseTo(0);
});
