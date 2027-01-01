import { describe, expect, it } from 'vitest';
import {
  ARENA_RX,
  Biome,
  DAY_TICKS,
  EnemyKind,
  Ev,
  Leg,
  PICKUP,
  SPOILS,
  World,
  clampToArena,
  decodeSnapshot,
  encodeSnapshot,
  sec,
  spoilAt,
} from '../src/index.ts';
import { SCENARIOS, buildWorld } from '../src/scenarios.ts';

type Leaves = typeof EnemyKind.EmberColossus | typeof EnemyKind.WhiteHunger;

/** Right after the last night of that boss, dead at that place, with somebody far away. */
function fallen(kind: Leaves, players = 1, x = 60): World {
  const w = new World(1);
  for (let id = 0; id < players; id++) w.addPlayer(id);
  w.setRoute(kind === EnemyKind.EmberColossus ? Biome.Volcano : Biome.Ice);
  w.start();
  Object.assign(w, { leg: Leg.LastNight, night: true });
  for (const { mover } of w.players.values()) Object.assign(mover, { x: -200, y: 0 });
  w.stock.fill(0);
  w.killEnemy(w.spawnEnemy(kind, x, 0)!);
  return w;
}
const run = (w: World, ticks: number): void => {
  for (let i = 0; i < ticks; i++) {
    w.events = [];
    w.step();
  }
};
const units = (w: World): number[] =>
  w.seeds.map((crop) =>
    w.pickups.filter((heap) => heap.crop === crop).reduce((sum, { lives }) => sum + lives.length, 0),
  );

describe('lo que deja un jefe', () => {
  it('son cuatro unidades de cada cultivo el Rescoldo y una el Hambre Blanca, cuantos sean', () => {
    for (const players of [1, 4])
      for (const [kind, each] of [
        [EnemyKind.EmberColossus, 4],
        [EnemyKind.WhiteHunger, 1],
      ] as const) {
        const w = fallen(kind, players);
        run(w, SPOILS.lands + 5);
        expect(units(w)).toEqual([each, each, each]);
        expect(w.spoils).toEqual([]);
      }
  });

  it('salta de sus restos cuando el cuerpo ha caído, y solo entonces cae al suelo', () => {
    const w = fallen(EnemyKind.WhiteHunger);
    run(w, SPOILS.lands - SPOILS.flies - 1);
    expect(w.events.filter(({ type }) => type === Ev.Spoils)).toEqual([]);
    run(w, 1);
    const seen = decodeSnapshot(encodeSnapshot(w)).events.filter(({ type }) => type === Ev.Spoils);
    expect(seen.map(({ a, target }) => [a, target])).toEqual(w.seeds.map((crop, slot) => [crop, slot]));
    for (const { x, y } of seen) expect(Math.hypot(x - 60, y)).toBeLessThan(1);
    run(w, SPOILS.flies - 1);
    expect(units(w)).toEqual([0, 0, 0]);
    run(w, 1);
    expect(units(w)).toEqual([1, 1, 1]);
    expect(w.pickups.map(({ x, y }) => ({ x, y }))).toEqual(w.seeds.map((_, slot) => spoilAt({ x: 60, y: 0 }, slot)));
  });

  it('nadie lo recoge antes de verlo caer, aunque ya esté allí', () => {
    const w = fallen(EnemyKind.WhiteHunger);
    const { mover } = w.players.get(0)!;
    for (let i = 0; i < SPOILS.lands - 1; i++) {
      Object.assign(mover, spoilAt({ x: 60, y: 0 }, 0));
      run(w, 1);
      expect(w.stock.every((units) => units === 0)).toBe(true);
    }
    for (let i = 0; i < 3; i++) {
      Object.assign(mover, spoilAt({ x: 60, y: 0 }, 0));
      run(w, 1);
    }
    expect(w.stock[w.seeds[0]]).toBe(1);
  });

  it('queda delante del cuerpo, a los dos lados, y siempre dentro del caparazón', () => {
    const slots = Array.from({ length: SPOILS.slots }, (_, slot) => slot);
    const places = slots.map((slot) => spoilAt({ x: 0, y: 0 }, slot));
    expect(new Set(places.map(({ x }) => Math.round(x))).size).toBe(SPOILS.slots);
    for (const { y } of places) expect(y).toBeGreaterThan(0);
    // The first three are already spread.
    expect(
      Math.max(...places.slice(0, 3).map(({ x }) => x)) - Math.min(...places.slice(0, 3).map(({ x }) => x)),
    ).toBeGreaterThan(SPOILS.x);
    for (const slot of slots) {
      const at = spoilAt({ x: ARENA_RX, y: 0 }, slot),
        kept = { ...at };
      clampToArena(kept);
      expect(kept).toEqual(at);
    }
  });

  it('espera en el suelo del caparazón hasta que la bestia deja el pueblo', () => {
    // The ice is the second land or the third: after it there is a village only if it is not the last one.
    const w = fallen(EnemyKind.WhiteHunger);
    run(w, SPOILS.lands + 1);
    const places = (): { x: number; y: number }[] =>
      w.pickups.filter(({ stays }) => stays).map(({ x, y }) => ({ x, y }));
    const there = places();
    expect(there).toHaveLength(3);
    expect(w.leg).toBe(Leg.Descent);
    w.dropPickup(w.seeds[0], 0, 100);
    while (w.leg !== Leg.Village || w.choice.length > 0) run(w, 1);
    for (let i = 0; i < PICKUP.life * 2 && w.clock < DAY_TICKS - 5; i++) run(w, 1);
    expect(w.leg).toBe(Leg.Village);
    expect(places()).toEqual(there);
    w.dropPickup(w.seeds[0], 0, 100);
    while (w.leg === Leg.Village) run(w, 1);
    expect(w.leg).toBe(Leg.Road);
    // What had just fallen goes on, as always.
    expect(w.pickups.map(({ stays }) => stays)).toEqual([false]);
  });
});

it('en la escena botin, lo que dejó el Rescoldo espera en el pueblo con el almacén lleno, y se va con la bestia a los doce segundos', () => {
  const w = buildWorld(SCENARIOS.botin);
  expect([w.leg, w.biome, w.room()]).toEqual([Leg.Village, Biome.Volcano, 0]);
  expect(units(w)).toEqual([4, 4, 4]);
  const { x } = w.players.get(0)!.mover;
  expect(w.pickups.every((heap) => heap.stays && Math.abs(heap.x - x) < ARENA_RX)).toBe(true);
  run(w, sec(12) - 1);
  expect(units(w)).toEqual([4, 4, 4]);
  run(w, 2);
  expect([w.leg, units(w)]).toEqual([Leg.Road, [0, 0, 0]]);
});
