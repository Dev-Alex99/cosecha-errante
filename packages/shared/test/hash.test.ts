import { describe, expect, it } from 'vitest';
import { Ev, type World } from '../src/index.ts';
import { StateHash } from '../src/hash.ts';
import { SCENARIOS, buildWorld } from '../src/scenarios.ts';
import { playRun } from './bot.ts';

const hashOf = (change: (w: World) => void = () => {}): string => {
  const w = buildWorld(SCENARIOS['noche-48']);
  w.projectiles.push({ id: 900, kind: 0, owner: 0, x: 1, y: 2, vx: 3, vy: 4, life: 5, damage: 6 });
  w.pickups.push({ id: 901, crop: 0, x: 1, y: 2, life: 3 });
  w.events.push({ type: Ev.Hit, x: 1, y: 2, a: 3 });
  change(w);
  const hash = new StateHash();
  hash.add(w);
  return hash.toString();
};

describe('the hash of a game', () => {
  it('is the same for the same seed and changes with the seed', () => {
    expect(playRun(1, 3).hash).toBe(playRun(1, 3).hash);
    expect(playRun(1, 3).hash).not.toBe(playRun(1, 4).hash);
  });

  it('notices the smallest change in any part of the state', () => {
    const changes: ((w: World) => void)[] = [
      (w) => w.tick++,
      (w) => (w.food += 1e-9),
      (w) => w.stock[2]++,
      (w) => (w.players.get(0)!.mover.x += 1e-9),
      (w) => (w.players.get(0)!.downed = true),
      (w) => w.plots[23].t++,
      (w) => (w.enemies[47].hp -= 1e-9),
      (w) => w.enemies.pop(),
      (w) => (w.projectiles[0].vy += 1e-9),
      (w) => w.pickups[0].life--,
      (w) => (w.events[0].a = 4),
    ];
    const hashes = [hashOf(), ...changes.map(hashOf)];
    expect(new Set(hashes).size).toBe(hashes.length);
  });

  it('does not depend on how a zero was reached', () => {
    expect(hashOf((w) => (w.distance = -0))).toBe(hashOf());
  });
});
