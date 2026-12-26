import { describe, expect, it } from 'vitest';
import { Btn, PLAYER, TICK_RATE, Upgrade, World, computeStats, type PlayerInput } from '../src/index.ts';

const input = (o: Partial<PlayerInput>): PlayerInput => ({
  seq: 1,
  mx: 0,
  my: 0,
  ax: 0,
  ay: -90,
  buttons: 0,
  crop: 0,
  ...o,
});

describe('the statistics of a player', () => {
  it('without upgrades are the numbers of the game', () => {
    const { speed, dashSpeed, dashTicks, dashCooldown, fireCooldown, useCooldown } = PLAYER;
    expect(computeStats([])).toEqual({ speed, dashSpeed, dashTicks, dashCooldown, fireCooldown, useCooldown });
  });

  it('change only in what the upgrade says, and ticks stay whole: the client gets them as whole numbers', () => {
    expect(computeStats([Upgrade.Trial])).toEqual({
      ...computeStats([]),
      speed: PLAYER.speed * 1.15,
      fireCooldown: 6,
    });
    const many = computeStats(Array.from({ length: 50 }, () => Upgrade.Trial));
    expect(many.fireCooldown).toBe(1);
  });

  it('are those of each one: whoever took the upgrade runs and shoots more, and nobody else does', () => {
    const w = new World(1);
    const [fast, plain] = [w.addPlayer(0), w.addPlayer(1)];
    fast.offer = [Upgrade.Trial];
    w.takeUpgrade(0, Upgrade.Trial);
    for (const p of [fast, plain]) Object.assign(p.mover, { x: -100, y: 60 });
    const shots = [0, 0];
    for (let t = 0; t < TICK_RATE; t++)
      for (const p of [fast, plain]) {
        const { length } = w.projectiles;
        w.applyInput(p.id, input({ mx: 127, buttons: Btn.Fire }));
        shots[p.id] += w.projectiles.length - length;
      }
    expect(plain.mover.x).toBeCloseTo(-100 + PLAYER.speed, 5);
    expect(fast.mover.x).toBeCloseTo(-100 + PLAYER.speed * 1.15, 5);
    expect(shots).toEqual([5, 4]);
  });
});

describe('an upgrade', () => {
  it('is only taken by whoever was offered it, and once', () => {
    const w = new World(1);
    const [p, other] = [w.addPlayer(0), w.addPlayer(1)];
    w.takeUpgrade(0, Upgrade.Trial);
    expect(p.upgrades).toEqual([]);
    p.offer = [Upgrade.Trial];
    w.takeUpgrade(1, Upgrade.Trial);
    w.takeUpgrade(3, Upgrade.Trial);
    w.takeUpgrade(0, 254 as never);
    expect([p.upgrades, other.upgrades]).toEqual([[], []]);
    w.takeUpgrade(0, Upgrade.Trial);
    w.takeUpgrade(0, Upgrade.Trial);
    expect([p.upgrades, p.offer, other.upgrades]).toEqual([[Upgrade.Trial], [], []]);
  });

  it('stays in the game with the body of who left', () => {
    const w = new World(1);
    w.addPlayer(0).offer = [Upgrade.Trial];
    w.addPlayer(1);
    w.start();
    w.takeUpgrade(0, Upgrade.Trial);
    w.removePlayer(0);
    expect(w.addPlayer(2).upgrades).toEqual([Upgrade.Trial]);
    expect(w.addPlayer(3).upgrades).toEqual([]);
  });
});
