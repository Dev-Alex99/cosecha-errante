import { describe, expect, it } from 'vitest';
import {
  BOMB,
  CORN_SHOT,
  Crop,
  ENEMIES,
  EnemyKind,
  Ev,
  SOB,
  STAYS,
  Shot,
  World,
  decodeSnapshot,
  encodeSnapshot,
  sec,
  type Enemy,
} from '../src/index.ts';

function playing(): World {
  const w = new World(7);
  w.addPlayer(0);
  w.setSeeds([Crop.Corn, Crop.Chili, Crop.Onion]);
  w.start();
  Object.assign(w, { enemies: [], beastHp: 200 });
  Object.assign(w.players.get(0)!.mover, { x: -200, y: 0 });
  return w;
}
const run = (w: World, ticks: number, each: () => void = () => {}): void => {
  for (let i = 0; i < ticks; i++) {
    w.step();
    each();
  }
};
const born = (w: World, kind: EnemyKind, x: number, y = 0): Enemy => w.spawnEnemy(kind, x, y, true)!;

describe('the awakened onion', () => {
  it('loses one layer with each blow, however strong it is', () => {
    const w = playing();
    const e = born(w, EnemyKind.Onion, 100);
    const each = e.maxHp / 5;
    const blow = (damage: number): number => {
      w.hurtEnemy(e, damage, 0, 0, 0, 0);
      return e.hp;
    };
    expect(blow(70)).toBeCloseTo(each * 4);
    expect(blow(each / 3)).toBeCloseTo(each * (4 - 1 / 3));
    expect(blow(70)).toBeCloseTo(each * 3);
    for (let i = 0; i < 3; i++) blow(70);
    expect(w.enemies.filter(({ hp }) => hp > 0)).toEqual([]);
  });

  it('says it when a blow is wasted on a layer, and not when it takes what it has', () => {
    const w = playing();
    const e = born(w, EnemyKind.Onion, 100);
    const told = (damage: number): number[] => {
      w.events = [];
      w.hurtEnemy(e, damage, 0, 0, 0, 0);
      return decodeSnapshot(encodeSnapshot(w)).events.flatMap(({ type, a, target }) => [type, a, target]);
    };
    expect(told(BOMB.damage)).toEqual([Ev.Dull, e.maxHp / 5, EnemyKind.Onion]);
    expect(told(CORN_SHOT.damage)).toEqual([Ev.Hit, CORN_SHOT.damage, EnemyKind.Onion]);
    // The second grain does not find a whole one, but almost.
    expect(told(CORN_SHOT.damage)[0]).toBe(Ev.Hit);
  });

  it('warns, hurts whoever is around, and what it cries goes on hurting whoever stays', () => {
    const w = playing(),
      p = w.players.get(0)!;
    const e = born(w, EnemyKind.Onion, 100);
    Object.assign(p.mover, { x: 125, y: 0 });
    e.cooldown = 0;
    run(w, 1);
    expect(e.state).toBe('warn');
    const tick = born(w, EnemyKind.Tick, 100, 25);
    run(w, SOB.warning - 1);
    expect([p.hp, tick.hp]).toEqual([100, tick.maxHp]);
    run(w, 1);
    expect(p.hp).toBe(100 - ENEMIES[EnemyKind.Onion].damage);
    expect(tick.hp).toBeLessThan(tick.maxHp);
    const after = p.hp;
    e.hp = 0;
    run(w, SOB.lasts);
    expect(p.hp).toBeLessThan(after);
    const { hp } = p;
    run(w, SOB.lasts);
    expect(p.hp).toBeGreaterThanOrEqual(hp);
  });

  it('goes up to whoever it follows, but not on top of them', () => {
    const w = playing();
    const e = born(w, EnemyKind.Onion, 0, 0);
    Object.assign(w.players.get(0)!.mover, { x: 0, y: 60 });
    const far = (): number => Math.hypot(e.x, e.y - w.players.get(0)!.mover.y);
    let closest = Infinity;
    run(w, sec(6), () => {
      w.players.get(0)!.hp = 100;
      // Without its blow, which keeps it still.
      e.cooldown = 9;
      closest = Math.min(closest, far());
    });
    expect(closest).toBeLessThan(SOB.from);
    expect(closest).toBeGreaterThan(SOB.from / 2 - 2);
  });

  it('rests between one sob and the next, and each of them is told', () => {
    const w = playing();
    const e = born(w, EnemyKind.Onion, 100);
    e.cooldown = 0;
    Object.assign(w.players.get(0)!.mover, { x: 120, y: 0 });
    const sobs: number[] = [];
    for (let i = 0; i < SOB.warning + SOB.rests + SOB.warning + 5; i++) {
      w.events = [];
      w.players.get(0)!.hp = 100;
      w.step();
      if (w.events.some(({ type, a }) => type === Ev.Slam && a === SOB.slam)) sobs.push(i);
    }
    expect(sobs).toHaveLength(2);
    expect(sobs[1] - sobs[0]).toBeGreaterThanOrEqual(SOB.rests);
  });

  it('what it has cried hurts whoever stands in it, parasites and bosses too, and nobody else', () => {
    const w = playing(),
      { mover } = w.players.get(0)!;
    w.beastHp = 1e6;
    const boss = born(w, EnemyKind.EmberColossus, 200);
    while (!w.targets().includes(boss)) w.step();
    /** What that place costs them, with the puddle at (100, 0). */
    const lost = (x: number): number[] => {
      const inside = [EnemyKind.Tick, EnemyKind.Pumpkin, EnemyKind.Nest].map((kind) => born(w, kind, x));
      const all = [...inside, boss];
      w.projectiles = [];
      w.launch({ kind: Shot.Sob, owner: 15, x: 100, y: 0, vx: 0, vy: 0, life: SOB.every, damage: SOB.damage, hits: 1 });
      const me = w.players.get(0)!;
      // Whoever has just been hurt is not hurt again for a while, which would say that nothing is done to them.
      Object.assign(me, { hp: 100, invuln: 0 });
      for (const e of all) e.hp = e.maxHp;
      // As they are when its turn comes: nobody has moved.
      Object.assign(mover, { x, y: 0 });
      Object.assign(boss, { x, y: 0 });
      STAYS[Shot.Sob]!(w, w.projectiles[0]);
      const spent = [100 - me.hp, ...all.map((e) => e.maxHp - e.hp)];
      w.enemies = [boss];
      return spent;
    };
    expect(lost(100).map((life) => life > 0)).toEqual([true, true, false, false, true]);
    expect(lost(100 + SOB.rx + 1)).toEqual([0, 0, 0, 0, 0]);
  });

  it('does not warn until somebody is close', () => {
    const w = playing();
    const e = born(w, EnemyKind.Onion, 100);
    e.cooldown = 0;
    Object.assign(w.players.get(0)!.mover, { x: 100 + SOB.from + 10, y: 0 });
    run(w, 1);
    expect(e.state).toBe('walk');
  });

  it('what it has cried hurts again from time to time, and not in every tick', () => {
    const w = playing(),
      me = w.players.get(0)!;
    Object.assign(me.mover, { x: 100, y: 0 });
    const tick = born(w, EnemyKind.Tick, 100);
    w.launch({ kind: Shot.Sob, owner: 15, x: 100, y: 0, vx: 0, vy: 0, life: 0, damage: SOB.damage, hits: 1 });
    const [puddle] = w.projectiles;
    const hurts: number[][] = [];
    for (puddle.life = SOB.every * 2; puddle.life > 0; puddle.life--) {
      Object.assign(me, { hp: 100, invuln: 0 });
      tick.hp = tick.maxHp;
      STAYS[Shot.Sob]!(w, puddle);
      if (me.hp < 100 || tick.hp < tick.maxHp) hurts.push([puddle.life, 100 - me.hp, tick.maxHp - tick.hp]);
    }
    expect(hurts).toEqual([SOB.every * 2, SOB.every].map((life) => [life, SOB.damage, SOB.soaks]));
  });

  it('what it cries is not what the players throw: it does not slow them nor anybody', () => {
    const w = playing();
    const tick = born(w, EnemyKind.Tick, 100);
    w.launch({ kind: Shot.Sob, owner: 15, x: 100, y: 0, vx: 0, vy: 0, life: 60, damage: 5, hits: 1 });
    run(w, 5);
    expect(tick.crying).toBe(0);
  });
});
