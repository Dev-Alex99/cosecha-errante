import { describe, expect, it, vi } from 'vitest';
import { Biome, Boon, Building, Ev, Feat, Upgrade, World } from '../src/index.ts';
import { StateHash, readState } from '../src/hash.ts';
import { SCENARIOS, buildWorld } from '../src/scenarios.ts';
import { playRun } from './run.ts';

/** A world with something of everything the state can hold. */
function fullWorld(): World {
  const w = buildWorld(SCENARIOS['noche-48']);
  const shot = {
    kind: 0,
    owner: 0,
    x: 1,
    y: 2,
    vx: 3,
    vy: 4,
    life: 5,
    damage: 6,
    hits: 1,
    radius: 8,
    leaves: 9,
  } as const;
  w.projectiles.push({ ...shot, id: 900, struck: 7 });
  w.spoils.push({ x: 5, y: 6, yields: 7, left: 8 });
  w.pickups.push({ id: 901, crop: 0, x: 1, y: 2, lives: [3, 4], stays: false });
  w.events.push({ type: Ev.Hit, x: 1, y: 2, a: 3, target: 0 });
  for (const p of w.players.values())
    Object.assign(p, {
      upgrades: [Upgrade.Trial],
      offer: [Upgrade.Trial],
      vote: Boon.Well,
      road: Biome.Ice,
      hat: Feat.Late,
    });
  Object.assign(w, { boons: [Boon.Well], choice: [Boon.Well], dimmed: [3], turn: Biome.Ice });
  w.village = { v: 1, relics: [Biome.Ice], works: { [Building.Granary]: { level: 1, given: [1, 2], relic: true } } };
  return w;
}

function hashOf(w: World): string {
  const hash = new StateHash();
  hash.add(w);
  return hash.toString();
}

interface Field {
  path: string;
  /** Changes it, and returns how to leave it as it was. */
  change: () => () => void;
}

/**
 * Every number, boolean and text of the state, taken from the world and not from what the hash reads. Only the names of the
 * world's own fields come from there: the compiler makes that list complete, and at run time private ones look the same.
 */
function fieldsOf(w: World): Field[] {
  const fields: Field[] = [];
  const visit = (owner: Record<string, unknown>, key: string, path: string): void => {
    const value = owner[key];
    if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'string')
      fields.push({
        path,
        change: () => {
          owner[key] = typeof value === 'boolean' ? !value : typeof value === 'number' ? value + 1 : `${value}?`;
          return () => (owner[key] = value);
        },
      });
    else {
      const inside = (value instanceof Map ? Object.fromEntries(value) : value) as Record<string, unknown>;
      if (Object.keys(inside).length === 0) throw new Error(`${path} is empty, so nothing proves that it is read`);
      for (const each of Object.keys(inside)) visit(inside, each, `${path}.${each}`);
    }
  };
  for (const key of Object.keys(readState(w))) visit(w as unknown as Record<string, unknown>, key, key);
  return fields;
}

describe('the hash of a game', () => {
  it('is the same for the same seed and changes with the seed', () => {
    expect(playRun(1, 3).hash).toBe(playRun(1, 3).hash);
    expect(playRun(1, 3).hash).not.toBe(playRun(1, 4).hash);
  });

  it('notices a change in any field of the state', () => {
    const w = fullWorld();
    const before = hashOf(w);
    const blind = fieldsOf(w).filter(({ change }) => {
      const restore = change();
      const same = hashOf(w) === before;
      restore();
      return same;
    });
    expect(blind.map(({ path }) => path)).toEqual([]);
    // Every change was undone, so each one was seen by itself.
    expect(hashOf(w)).toBe(before);
  });

  it('notices the smallest change and what is missing', () => {
    const changes: ((w: World) => void)[] = [
      () => {},
      (w) => (w.food += 1e-9),
      (w) => (w.enemies[47].hp -= 1e-9),
      (w) => w.enemies.pop(),
      (w) => w.events.pop(),
    ];
    const hashes = changes.map((change) => {
      const w = fullWorld();
      change(w);
      return hashOf(w);
    });
    expect(new Set(hashes).size).toBe(hashes.length);
  });

  it('of a whole game includes the events of every tick', () => {
    const step = Reflect.get(World.prototype, 'step') as (this: World) => void;
    const before = playRun(1, 3).hash;
    const spy = vi.spyOn(World.prototype, 'step').mockImplementation(function (this: World) {
      step.call(this);
      if (this.tick === 7) this.events.push({ type: Ev.Hit, x: 1, y: 2, a: 3, target: 0 });
    });
    const after = playRun(1, 3).hash;
    spy.mockRestore();
    expect(after).not.toBe(before);
  });

  it('does not depend on how a zero was reached', () => {
    const w = fullWorld();
    w.distance = 0;
    const before = hashOf(w);
    w.distance = -0;
    expect(hashOf(w)).toBe(before);
  });
});
