import { describe, expect, it } from 'vitest';
import {
  BRISTLES,
  Crop,
  DECOY,
  EnemyKind,
  Ev,
  LANTERNS,
  LANTERN_REACH,
  Leg,
  QUEEN,
  Shot,
  Stage,
  World,
  sec,
  type Enemy,
  type Projectile,
} from '../src/index.ts';
import { gnaw } from '../src/content/crops/turnip.ts';
import { FIRST_REIGN, nestQueen } from '../src/content/enemies/nest-queen.ts';
import { besideLava } from '../src/content/minds/ember-lava.ts';
import { born, decoys, playing, run, stick } from './turnip-world.ts';

describe('a turnip that a boss finds', () => {
  function facing(kind: EnemyKind, state: string, more: Partial<Enemy> = {}): { w: World; boss: Enemy } {
    const w = playing();
    Object.assign(w, { leg: Leg.LastNight, night: true, clock: sec(5), beastHp: 1e5 });
    const boss = born(w, kind, 150, 40);
    Object.assign(boss, { state, age: 0, ...more });
    return { w, boss };
  }

  it('chokes the Queen, who wanted it more than any plant and gets nothing out of it', () => {
    const { w, boss } = facing(EnemyKind.NestQueen, 'walk');
    Object.assign(w.plots[0], { stage: Stage.Ripe, crop: Crop.Corn });
    // So much that the blow is far from her next part.
    Object.assign(boss, { maxHp: 1000, hp: 950 });
    const { hp } = boss;
    stick(w, 190, 60);
    while (boss.state !== 'eat') w.step();
    expect(Math.hypot(boss.x - 190, boss.y + QUEEN.behind - 60)).toBeLessThan(QUEEN.reach);
    while (boss.state === 'eat') w.step();
    expect(boss.state).toBe('reel');
    // It pricks her too, and nobody gets the credit.
    expect(boss.hp).toBe(hp - (BRISTLES.damage - nestQueen.armour));
    expect(boss.lastHitBy).not.toBe(0);
    run(w, 1);
    expect(decoys(w)).toBe(0);
    expect(w.plots[0].stage).toBe(Stage.Ripe);
  });

  it('is not swallowed before she has finished eating it, and no longer counts if somebody uproots it', () => {
    const { w, boss } = facing(EnemyKind.NestQueen, 'eat');
    const lure = stick(w, boss.x, boss.y + QUEEN.behind);
    run(w, 5);
    expect(boss.state).toBe('eat');
    expect(decoys(w)).toBe(1);
    lure.life = 0;
    run(w, 2);
    expect(boss).toMatchObject({ state: 'reel', hp: boss.maxHp });
  });

  it('only makes wary a boss that has seen one', () => {
    const { w, boss } = facing(EnemyKind.NestQueen, 'walk');
    run(w, 5);
    expect(boss.wary).toBe(0);
    stick(w, 190, 60);
    run(w, 1);
    expect(boss.wary).toBeGreaterThan(DECOY.wary);
  });

  it('takes no part of her life from a boss: that is for the shots', () => {
    const { w, boss } = facing(EnemyKind.NestQueen, 'eat');
    const next = boss.maxHp * FIRST_REIGN.steps[0][0];
    boss.hp = Math.ceil(next) + 3;
    stick(w, boss.x, boss.y + QUEEN.behind);
    while (boss.state === 'eat') w.step();
    expect(boss).toMatchObject({ state: 'reel', brood: 0 });
    expect(boss.hp).toBeGreaterThan(next);
  });

  it('bursts only if its time is over: not in the mouth of a boss, nor in the lava', () => {
    const { w, boss } = facing(EnemyKind.NestQueen, 'eat');
    const lures = [stick(w, boss.x, boss.y + QUEEN.behind), stick(w, -160, 130)];
    const ticks = lures.map(({ x, y }) => born(w, EnemyKind.Tick, x, y + 30));
    w.launch({ kind: Shot.Swell, owner: -1, x: -160, y: 130, vx: 0, vy: 0, life: 3, damage: 0, hits: 1 });
    while (decoys(w) > 0) {
      lures.forEach(({ x, y }, i) => Object.assign(ticks[i], { x, y: y + 30, cooldown: 9 }));
      w.step();
      // As if many had bitten them already.
      for (const lure of lures) Object.assign(lure, { damage: 90 });
    }
    expect(lures.every(({ life }) => life < 0)).toBe(true);
    expect(ticks.map(({ hp }) => hp)).toEqual([30, 30]);
  });

  it('takes no part of her life from a boss with its thorns either', () => {
    const { w, boss } = facing(EnemyKind.NestQueen, 'reel');
    const next = boss.maxHp * FIRST_REIGN.steps[0][0];
    boss.hp = Math.ceil(next) + 3;
    const lure = stick(w, boss.x + 10, boss.y);
    gnaw(lure, 9);
    lure.life = 1;
    run(w, 1);
    expect(boss.hp).toBeLessThan(Math.ceil(next) + 3);
    expect(boss.hp).toBeGreaterThan(next);
    expect(boss.brood).toBe(0);
  });

  it.each([
    ['the Queen', EnemyKind.NestQueen, 'walk', 0],
    ['the Rescoldo, and its lava', EnemyKind.EmberColossus, 'flow', 3],
  ])('does not keep %s from the heart, however many are thrown', (_, kind, state, brood) => {
    const { w, boss } = facing(kind, state, { brood, dx: sec(2) });
    let bites = 0;
    run(w, sec(60), () => {
      w.enemies = [boss];
      Object.assign(w, { clock: sec(5) });
      if (decoys(w) === 0) stick(w, 190, 60);
      bites += w.events.filter(({ type }) => type === Ev.HeartHurt).length;
    });
    expect(bites).toBeGreaterThan(3);
  });

  it('does not choke the White Hunger twice in a row', () => {
    const { w, boss } = facing(EnemyKind.WhiteHunger, 'inhale', { dx: sec(9) });
    const breath = (): string => {
      stick(w, boss.x - 90, boss.y);
      while (boss.state === 'inhale') w.step();
      return boss.state;
    };
    expect(breath()).toBe('choke');
    Object.assign(boss, { state: 'inhale', age: 0 });
    expect(breath()).toBe('exhale');
    run(w, DECOY.wary);
    Object.assign(boss, { state: 'inhale', age: 0 });
    expect(breath()).toBe('choke');
  });

  it('does not reach the Queen from the other side of the shell', () => {
    const { w, boss } = facing(EnemyKind.NestQueen, 'walk');
    Object.assign(w.plots[0], { stage: Stage.Growing, crop: Crop.Corn });
    stick(w, 150 - DECOY.calls - 20, 40);
    Object.assign(boss, { x: 150, y: 40 });
    Object.assign(w.players.get(0)!.mover, { x: 0, y: -200 });
    const toHeart = Math.hypot(boss.x, boss.y);
    run(w, 10);
    expect(Math.hypot(boss.x, boss.y)).toBeLessThan(toHeart - 3);
    expect(boss.state).toBe('walk');
  });

  it('has the lava of the Rescoldo fall on it, and not on the plants, and burns there', () => {
    const { w } = facing(EnemyKind.EmberColossus, 'stoke', { brood: 4 });
    for (const plot of w.plots) Object.assign(plot, { stage: Stage.Ripe, crop: Crop.Corn });
    const lure = stick(w, -160, 130);
    const swells = (): Projectile[] => w.projectiles.filter(({ kind }) => kind === Shot.Swell);
    while (swells().length === 0) w.step();
    expect(swells()).toMatchObject([{ x: -160, y: 130 }]);
    lure.life = DECOY.lasts;
    while (swells().length > 0) w.step();
    expect(w.projectiles.some(({ kind }) => kind === Shot.Lava)).toBe(true);
    run(w, 1);
    expect(decoys(w)).toBe(0);
  });

  it('has no more lava called on it while there is some, or there will be', () => {
    const { w, boss } = facing(EnemyKind.EmberColossus, 'stoke');
    Object.assign(w.plots[0], { stage: Stage.Ripe, crop: Crop.Corn });
    const lure = stick(w, -160, 130);
    expect(besideLava(w, boss)).toBe(lure);
    const calls = [Shot.Pebble, Shot.Swell, Shot.Lava].map((kind) => {
      w.projectiles = [lure];
      w.launch({ kind, owner: -1, x: -160, y: 130, vx: 0, vy: 0, life: 9, damage: 1, hits: 1 });
      return besideLava(w, boss) === lure;
    });
    expect(calls).toEqual([true, false, false]);
  });

  it('burns only if the lava falls on it', () => {
    const { w } = facing(EnemyKind.EmberColossus, 'stoke');
    w.enemies = [];
    stick(w, -160, 130);
    stick(w, 200, -130);
    const pebble = { kind: Shot.Pebble, owner: 0, x: -160, y: 130, vx: 0, vy: 0, life: 9, damage: 1, hits: 1 };
    w.launch(pebble);
    w.launch({ ...pebble, kind: Shot.Swell, owner: -1, life: 2 });
    run(w, 3);
    expect(w.projectiles.filter(({ kind }) => kind === Shot.Decoy)).toMatchObject([{ x: 200, y: -130 }]);
    expect(w.projectiles.some(({ kind }) => kind === Shot.Pebble)).toBe(true);
  });

  it('is not found by the White Hunger before it settles', () => {
    const { w, boss } = facing(EnemyKind.WhiteHunger, 'stalk', { brood: 3, dy: 0, x: -262, y: 0 });
    Object.assign(w.players.get(0)!.mover, { x: 240, y: 60 });
    stick(w, boss.x + 20, boss.y);
    run(w, 2);
    expect(boss.state).toBe('stalk');
    expect(decoys(w)).toBe(1);
  });

  it('shows the White Hunger in its blizzard, and is gone', () => {
    const { w, boss } = facing(EnemyKind.WhiteHunger, 'stalk', { brood: 3, dy: 0 });
    // Far from any lantern.
    const dark = { x: -262, y: 0 };
    Object.assign(boss, dark);
    expect(LANTERNS.every(({ x, y }) => Math.hypot(x - dark.x, y - dark.y) > LANTERN_REACH)).toBe(true);
    Object.assign(w.players.get(0)!.mover, { x: 240, y: 60 });
    // It has already calmed down since it hid, and nothing has found it.
    boss.age = sec(1);
    run(w, 2);
    expect(boss.state).toBe('stalk');
    stick(w, boss.x + 20, boss.y);
    run(w, 1);
    expect(boss.state).toBe('bared');
    run(w, 1);
    expect(decoys(w)).toBe(0);
  });

  it.each([
    ['inhale', 'choke', 0],
    ['crave', 'retch', 6],
  ])('cuts the breath of the White Hunger when it is breathed in: %s', (state, cut, brood) => {
    const { w, boss } = facing(EnemyKind.WhiteHunger, state, { brood, dx: sec(9) });
    Object.assign(w.stock, [5, 5]);
    stick(w, boss.x - 90, boss.y);
    run(w, 5);
    expect(boss.state).toBe(state);
    run(w, sec(0.5));
    expect(boss.state).toBe(cut);
    expect(w.projectiles.some(({ kind }) => kind === Shot.Frost)).toBe(false);
    expect(w.iced.every((units) => units === 0)).toBe(true);
  });
});
