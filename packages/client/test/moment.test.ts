import { describe, expect, it } from 'vitest';
import { ENEMIES, EnemyKind, decodeSnapshot, encodeSnapshot, sec, World, type Snapshot } from '@ce/shared';
import { stateAt } from '../src/render/moment.ts';

const EVERY = 2;

/** A tick bites the heart, as the server lives it and as the snapshots, one every two ticks, tell it. */
function bites(offset: number) {
  const w = new World(1);
  w.addPlayer(0);
  w.start();
  const { id } = w.spawnEnemy(EnemyKind.Tick, 30, 0)!;
  Object.assign(w.players.get(0)!.mover, { x: -200, y: 0 });
  const lived: { state: string; age: number }[] = [];
  const snapshots: Snapshot[] = [];
  for (let tick = 0; tick < sec(3); tick++) {
    const [{ state, age }] = w.enemies;
    lived.push({ state, age });
    if (tick % EVERY === offset) snapshots.push(decodeSnapshot(encodeSnapshot(w)));
    w.step();
  }
  return { lived, snapshots, id };
}

describe('lo que hace un enemigo en el momento que se dibuja', () => {
  it.each([0, 1])('es lo que hacía entonces, tick a tick y con decimales (envíos en tick %i)', (offset) => {
    const { lived, snapshots, id } = bites(offset);
    for (let i = 1; i < snapshots.length; i++) {
      const [a, b] = [snapshots[i - 1], snapshots[i]];
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        const tick = a.tick + t * EVERY;
        const then = lived[Math.floor(tick)];
        expect(stateAt({ a, b, t }, b.enemies.get(id)!, { state: '', age: 0 })).toEqual({
          state: then.state,
          age: then.age + (tick % 1),
        });
      }
    }
    expect(new Set(lived.map(({ state }) => state))).toEqual(new Set(Object.keys(ENEMIES[EnemyKind.Tick].states)));
  });

  it('del que acaba de nacer es lo primero que hace', () => {
    const { snapshots, id } = bites(0);
    const [a, b] = snapshots;
    a.enemies.clear();
    expect(stateAt({ a, b, t: 0.1 }, { ...b.enemies.get(id)!, age: 1 }, { state: '', age: 0 })).toEqual({
      state: 'walk',
      age: 0,
    });
  });
});
