import { describe, expect, it } from 'vitest';
import { bossPace } from '../src/content/minds/onion.ts';
import {
  BEAST,
  BOMB,
  Btn,
  CORN_SHOT,
  CROPS,
  Crop,
  ENEMIES,
  EnemyKind,
  Ev,
  MOUTH,
  PLOTS,
  SOB,
  STAYS,
  Shot,
  Stage,
  TEARS,
  Upgrade,
  Weeps,
  World,
  armourOf,
  computeStats,
  decodeSnapshot,
  encodeSnapshot,
  sec,
  weepsOf,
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
/** The tears of an onion that has just broken there. */
function cry(w: World, x: number, y: number): void {
  const { tearTicks: life } = w.statsOf(0);
  w.launch({ kind: Shot.Tears, owner: 0, x, y, vx: 0, vy: 0, life, damage: 0, hits: 1 });
}
const born = (w: World, kind: EnemyKind, x: number, y = 0): Enemy => w.spawnEnemy(kind, x, y, true)!;
const clouds = (w: World): number => w.projectiles.filter(({ kind }) => kind === Shot.Tears).length;

describe('the tears of an onion', () => {
  it('stay where it breaks for five seconds, and hardly hurt', () => {
    const w = playing(),
      p = w.players.get(0)!;
    Object.assign(p.mover, { x: 0, y: 40 });
    const near = born(w, EnemyKind.Pumpkin, 100, 40),
      far = born(w, EnemyKind.Pumpkin, 100, -90);
    w.stock[Crop.Onion] = 1;
    w.applyInput(0, { seq: 1, mx: 0, my: 0, ax: 100, ay: 40, buttons: Btn.Use, crop: Crop.Onion });
    run(w, TEARS.flight);
    expect([near.maxHp - near.hp, far.maxHp - far.hp]).toEqual([TEARS.damage, 0]);
    expect(clouds(w)).toBe(1);
    run(w, TEARS.lasts - 1);
    expect(clouds(w)).toBe(1);
    run(w, 1);
    expect(clouds(w)).toBe(0);
  });

  it('break no further than it can be thrown', () => {
    const w = playing();
    Object.assign(w.players.get(0)!.mover, { x: 0, y: 40 });
    w.stock[Crop.Onion] = 1;
    w.applyInput(0, { seq: 1, mx: 0, my: 0, ax: 400, ay: 40, buttons: Btn.Use, crop: Crop.Onion });
    run(w, TEARS.flight);
    expect(w.projectiles).toMatchObject([{ kind: Shot.Tears }]);
    expect(w.projectiles[0].x).toBeCloseTo(TEARS.range, 0);
  });

  it('can be let go at the feet of whoever throws it', () => {
    const w = playing();
    w.stock[Crop.Onion] = 1;
    w.applyInput(0, { seq: 1, mx: 0, my: 0, ax: -200, ay: 0, buttons: Btn.Use, crop: Crop.Onion });
    run(w, TEARS.flight);
    expect(w.projectiles).toMatchObject([{ kind: Shot.Tears, x: -200, y: 0 }]);
  });

  it('do nothing to a nest', () => {
    const w = playing();
    const nest = born(w, EnemyKind.Nest, 100);
    // More than its armour takes away.
    const damage = armourOf(ENEMIES[EnemyKind.Nest], nest.state) + TEARS.damage;
    w.launch({ kind: Shot.Onion, owner: 0, x: 100, y: 0, vx: 0, vy: 0, life: 1, damage, hits: 1 });
    run(w, 20);
    expect([nest.hp, nest.state, nest.crying]).toEqual([nest.maxHp, 'shut', 0]);
  });

  it('slow down whoever crosses them, who goes on as before on the way out', () => {
    const w = playing();
    cry(w, 150, 0);
    const e = born(w, EnemyKind.Tick, 170);
    e.hp = 1000;
    const { speed } = ENEMIES[EnemyKind.Tick];
    const steps: number[] = [];
    let { x } = e;
    run(w, sec(4), () => {
      steps.push((x - e.x) * sec(1));
      ({ x } = e);
    });
    expect(steps[3]).toBeCloseTo(speed * TEARS.pace);
    expect(e.x).toBeLessThan(150 - TEARS.rx);
    expect(steps.at(-1)).toBeCloseTo(speed);
  });

  it('let nobody bite the heart, nor eat a plant, while they last', () => {
    const w = playing();
    cry(w, 0, 0);
    const { beastHp } = w;
    const tick = born(w, EnemyKind.Tick, 24);
    cry(w, PLOTS[3].x, PLOTS[3].y);
    Object.assign(w.plots[3], { stage: Stage.Growing, crop: Crop.Corn });
    const locust = born(w, EnemyKind.Locust, PLOTS[3].x, PLOTS[3].y);
    locust.state = 'eat';
    tick.hp = locust.hp = 1000;
    run(w, TEARS.lasts - 2);
    expect(w.beastHp).toBe(beastHp);
    expect([w.plots[3].stage, locust.state]).toEqual([Stage.Growing, 'walk']);
    run(w, sec(6));
    expect(w.beastHp).toBeLessThan(beastHp);
    expect(w.plots[3].stage).toBe(Stage.Empty);
  });

  it('last longer for whoever has the upgrade', () => {
    const { tearTicks } = computeStats([Upgrade.LongCry]);
    expect(tearTicks).toBeGreaterThan(TEARS.lasts * 1.3);
    // In a snapshot they are one byte.
    expect(tearTicks).toBeLessThan(256);
    const w = playing();
    w.players.get(0)!.upgrades = [Upgrade.LongCry];
    w.stock[Crop.Onion] = 1;
    w.applyInput(0, { seq: 1, mx: 0, my: 0, ax: 100, ay: 40, buttons: Btn.Use, crop: Crop.Onion });
    run(w, 1);
    // Even if they go while it is in the air. What it does is still theirs.
    w.removePlayer(0);
    run(w, TEARS.flight - 1);
    expect(w.projectiles).toMatchObject([{ kind: Shot.Tears, owner: 0, life: tearTicks }]);
  });

  it('sting whoever stays in them, and no more for being two', () => {
    const lost = (count: number): number => {
      const w = playing();
      const e = born(w, EnemyKind.Pumpkin, 100);
      for (let i = 0; i < count; i++) cry(w, 100, 0);
      run(w, sec(1));
      return e.maxHp - e.hp;
    };
    expect(lost(0)).toBe(0);
    expect(lost(1)).toBeCloseTo(TEARS.stings, 0);
    expect(lost(2)).toBeCloseTo(lost(1));
  });

  it('only tire a boss: the rest cry as long as they are in them', () => {
    const w = playing();
    const e = born(w, EnemyKind.Pumpkin, 100);
    run(w, TEARS.tires + 10, () => {
      w.projectiles = [];
      cry(w, e.x, e.y);
      e.hp = e.maxHp;
    });
    expect([e.wept, weepsOf(e)]).toEqual([0, Weeps.Yes]);
  });

  it('leave whoever cries open: every blow does more, and no crust takes much of it', () => {
    const w = playing();
    const blow = (e: Enemy, damage: number, crying: number, trampled = false): number => {
      Object.assign(e, { hp: e.maxHp, crying });
      if (trampled) w.trample(e, damage, 0, 0, 0);
      else w.hurtEnemy(e, damage, 0, 0, 0, 0);
      return e.maxHp - e.hp;
    };
    const plant = born(w, EnemyKind.Pumpkin, 100);
    expect(blow(plant, 20, 0)).toBe(20);
    expect(blow(plant, 20, 2)).toBe(20 * TEARS.exposes);
    const boss = born(w, EnemyKind.EmberColossus, 200);
    while (!w.targets().includes(boss)) w.step();
    boss.state = 'walk';
    // Less than what one blow can take from it at most.
    expect(blow(boss, 14, 0)).toBe(0);
    expect(blow(boss, 14, 2)).toBe(14 * TEARS.exposes - TEARS.crust);
    // An awakened plant never minds the armour, and it does not give it anything back either.
    expect(blow(boss, 5, 2, true)).toBeCloseTo(blow(boss, 5, 0, true) * TEARS.exposes);
  });

  it('can finish somebody, for whoever threw them, and do nothing to a nest', () => {
    const w = playing();
    const tick = born(w, EnemyKind.Tick, 100),
      nest = born(w, EnemyKind.Nest, 110);
    tick.hp = 1;
    cry(w, 100, 0);
    run(w, 10);
    expect(w.enemies).toEqual([nest]);
    expect(w.players.get(0)!.kills).toBe(1);
    expect(nest.hp).toBe(nest.maxHp);
  });

  describe('on a boss', () => {
    function facing(kind: EnemyKind): { w: World; boss: Enemy } {
      const w = playing();
      w.beastHp = 1e6;
      const boss = born(w, kind, 200);
      // While it comes up nothing touches it.
      while (!w.targets().includes(boss)) w.step();
      return { w, boss };
    }
    /** So many clouds that follow it wherever it goes, for that long. What it cries in each tick. */
    function drown(w: World, boss: Enemy, ticks: number, count = 1): Weeps[] {
      return Array.from({ length: ticks }, () => {
        w.projectiles = w.projectiles.filter(({ kind }) => kind !== Shot.Tears);
        for (let i = 0; i < count; i++) cry(w, boss.x, boss.y);
        boss.hp = boss.maxHp;
        w.step();
        return weepsOf(boss);
      });
    }
    const first = (seen: Weeps[], what: Weeps): number => seen.indexOf(what);

    it('they make it cry less and less, and in the end none of them does anything to it', () => {
      const { w, boss } = facing(EnemyKind.EmberColossus);
      const seen = drown(w, boss, TEARS.tires + 10);
      expect([first(seen, Weeps.Yes), first(seen, Weeps.Less), first(seen, Weeps.Dry)]).toEqual([
        0,
        TEARS.tires / 2,
        TEARS.tires,
      ]);
      expect(bossPace(boss)).toBe(1);
    });

    it('four players do not hold it for longer than one', () => {
      const { w, boss } = facing(EnemyKind.EmberColossus);
      expect(first(drown(w, boss, TEARS.tires + 10, 4), Weeps.Dry)).toBe(TEARS.tires);
    });

    it('cries again after a while, as if it had never done it', () => {
      const { w, boss } = facing(EnemyKind.EmberColossus);
      const seen = drown(w, boss, TEARS.tires + TEARS.dries + 2);
      expect(seen.filter((weeps) => weeps === Weeps.Dry)).toHaveLength(TEARS.dries);
      expect(seen.at(-1)).toBe(Weeps.Yes);
      expect(boss.wept).toBeLessThan(5);
    });

    it('forgets a cloud that nobody follows with another', () => {
      const { w, boss } = facing(EnemyKind.EmberColossus);
      drown(w, boss, 60);
      w.projectiles = [];
      run(w, 70 * TEARS.forgets);
      expect(boss.wept).toBe(0);
    });

    it('is told to whoever looks', () => {
      const { w, boss } = facing(EnemyKind.EmberColossus);
      const told = (): Weeps => decodeSnapshot(encodeSnapshot(w)).enemies.get(boss.id)!.weeps;
      expect(told()).toBe(Weeps.No);
      drown(w, boss, 2);
      expect(told()).toBe(Weeps.Yes);
      drown(w, boss, TEARS.tires);
      expect(told()).toBe(Weeps.Dry);
    });

    it('only slows it down: its blows go on', () => {
      const { w, boss } = facing(EnemyKind.EmberColossus);
      boss.cooldown = 0;
      cry(w, boss.x, boss.y);
      const { x, y } = boss;
      run(w, 1);
      expect(boss.cooldown).toBe(0);
      const step = Math.hypot(x - boss.x, y - boss.y) * sec(1);
      expect(step).toBeCloseTo(ENEMIES[boss.kind].speed * TEARS.boss, 0);
    });
  });

  it('find the White Hunger in its blizzard', () => {
    const w = playing();
    const boss = born(w, EnemyKind.WhiteHunger, 200, 60);
    Object.assign(boss, { state: 'stalk', brood: 3, age: 1, dy: 0 });
    run(w, 1);
    expect(boss.state).toBe('stalk');
    cry(w, boss.x, boss.y);
    run(w, 60);
    expect(boss.state).not.toBe('stalk');
  });
});

describe('the beast that eats an onion', () => {
  const eat = (w: World): void => {
    const p = w.players.get(0)!;
    Object.assign(p.mover, { x: MOUTH.x, y: MOUTH.y });
    p.interactCd = 0;
    w.stock[Crop.Onion]++;
    w.events.length = 0;
    w.applyInput(0, { seq: 1, mx: 0, my: 0, ax: 0, ay: 0, buttons: Btn.Interact, crop: Crop.Onion });
  };
  const { waters, grows } = CROPS[Crop.Onion].effect!.weeps!;

  it('waters only some of the dry plots, the closest to its heart, and says which', () => {
    const w = playing();
    w.plots.forEach((plot) => Object.assign(plot, { stage: Stage.Dry, crop: Crop.Chili, patience: 0.2, t: 90 }));
    eat(w);
    const wet = w.plots.flatMap(({ stage }, i) => (stage === Stage.Growing ? i : []));
    expect(wet).toHaveLength(waters);
    // As if somebody had done it by hand.
    for (const i of wet) expect(w.plots[i]).toMatchObject({ t: 0, patience: 1 });
    expect(waters).toBeLessThan(w.plots.length / 2);
    const far = (i: number): number => Math.hypot(PLOTS[i].x, PLOTS[i].y);
    const dry = w.plots.flatMap(({ stage }, i) => (stage === Stage.Dry ? i : []));
    expect(Math.max(...wet.map(far))).toBeLessThanOrEqual(Math.min(...dry.map(far)));
    const said = w.events.filter(({ type }) => type === Ev.Weep);
    expect(new Set(said.map(({ x, y, a }) => `${x} ${y} ${a}`))).toEqual(
      new Set(wet.map((i) => `${PLOTS[i].x} ${PLOTS[i].y} ${Crop.Chili}`)),
    );
  });

  it('is less hungry while it cries, also with nothing left, and it adds up only so far', () => {
    const w = playing();
    const { lasts } = CROPS[Crop.Onion].effect!.weeps!;
    eat(w);
    expect(w.tearful).toBe(lasts);
    /** What it loses in as many ticks crying as afterwards, one for the other. */
    const less = (what: 'food' | 'beastHp', ticks: number): number => {
      const [from, half] = [w[what], (run(w, ticks), w[what])];
      expect(w.tearful).toBe(0);
      run(w, ticks);
      return (from - half) / (half - w[what]);
    };
    expect(less('food', lasts)).toBeCloseTo(BEAST.tearfulHunger);
    Object.assign(w, { food: 0, tearful: 10 });
    expect(less('beastHp', 10)).toBeCloseTo(BEAST.tearfulHunger);
    for (let i = 0; i < 9; i++) eat(w);
    expect(w.tearful).toBe(BEAST.tearfulMax);
    expect(decodeSnapshot(encodeSnapshot(w)).tearful).toBeCloseTo(BEAST.tearfulMax);
  });

  it('makes what already grows gain some time, but not what is ripe nor under the ice', () => {
    const w = playing();
    const { Growing, Ripe } = Stage;
    Object.assign(w.plots[0], { stage: Growing, crop: Crop.Corn, t: 10 });
    Object.assign(w.plots[1], { stage: Ripe, crop: Crop.Corn, t: 10 });
    Object.assign(w.plots[2], { stage: Growing, crop: Crop.Corn, t: 10, frozen: true });
    Object.assign(w.plots[3], { stage: Stage.Dry, crop: Crop.Corn, frozen: true });
    eat(w);
    expect(w.plots.slice(0, 4).map(({ t }) => t)).toEqual([10 + grows, 10, 10, 0]);
    expect(w.plots[3].stage).toBe(Stage.Dry);
  });
});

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
