import { describe, expect, it } from 'vitest';
import {
  BEAST,
  BRISTLES,
  BURST,
  BURROW,
  Biome,
  Btn,
  CROPS,
  Crop,
  DECOY,
  ENEMIES,
  EnemyKind,
  Ev,
  MOUTH,
  PLOTS,
  RUINS,
  Shot,
  Stage,
  USUAL_SEEDS,
  World,
  canAskFor,
  decodeSnapshot,
  encodeSnapshot,
  sec,
  type Enemy,
} from '../src/index.ts';
import { gnaw } from '../src/content/crops/turnip.ts';
import { worksOf } from '../src/village.ts';
import { born, decoys, playing, run, stick } from './turnip-world.ts';

const press = (w: World, buttons: number, ax = 0, ay = 0): void =>
  w.applyInput(0, { seq: 1, mx: 0, my: 0, ax, ay, buttons, crop: Crop.Turnip });

describe('a turnip that is thrown', () => {
  it('sticks where the player aims, no further than it can be thrown, and stays there for a while', () => {
    const w = playing();
    w.stock[Crop.Turnip] = 1;
    press(w, Btn.Use, 400);
    run(w, DECOY.flight);
    expect(w.projectiles).toMatchObject([{ kind: Shot.Decoy, owner: 0, vx: 0, vy: 0 }]);
    expect(w.projectiles[0].x).toBeCloseTo(-260 + DECOY.range, 0);
    run(w, DECOY.lasts - 1);
    expect(decoys(w)).toBe(1);
    run(w, 1);
    expect(decoys(w)).toBe(0);
  });

  it('sticks at the feet of whoever aims at themselves', () => {
    const w = playing();
    w.stock[Crop.Turnip] = 1;
    press(w, Btn.Use, -260);
    run(w, DECOY.flight);
    expect(w.projectiles).toMatchObject([{ kind: Shot.Decoy, x: -260, y: 0 }]);
  });

  it('says how much is left of it in a snapshot', () => {
    const w = playing(),
      lure = stick(w, 100);
    const told = (): number => decodeSnapshot(encodeSnapshot(w)).shots.get(lure.id)!.life;
    expect(told()).toBe(DECOY.lasts);
    lure.life -= DECOY.bite;
    expect(told()).toBe(DECOY.lasts - DECOY.bite);
  });

  it('is what a tick bites instead of the heart, until nothing is left', () => {
    const w = playing();
    stick(w, 60, 50);
    const tick = Object.assign(born(w, EnemyKind.Tick, 30, 10), { hp: 500, maxHp: 500 });
    let bitten = 0;
    while (decoys(w) > 0) {
      w.step();
      bitten++;
      expect(w.beastHp).toBe(200);
    }
    // Its bites have taken from its time.
    expect(bitten).toBeLessThan(DECOY.lasts - DECOY.bite);
    run(w, sec(5));
    expect(w.beastHp).toBeLessThan(200);
    expect(tick.hp).toBeLessThan(tick.maxHp);
  });

  it('saves the heart from a bite that was already coming, and whoever they were after', () => {
    const w = playing(),
      p = w.players.get(0)!;
    const tick = born(w, EnemyKind.Tick, 24);
    while (tick.state !== 'warn') w.step();
    stick(w, 80);
    run(w, sec(1));
    expect(w.beastHp).toBe(200);
    Object.assign(p.mover, { x: tick.x + 20, y: tick.y });
    w.projectiles = [];
    stick(w, tick.x - 60, tick.y);
    run(w, sec(1.5));
    expect(p.hp).toBe(100);
    expect(tick.x).toBeLessThan(p.mover.x - 40);
  });

  it('takes a locust away from what it was eating', () => {
    const w = playing();
    const { x, y } = PLOTS[3];
    Object.assign(w.plots[3], { stage: Stage.Growing, crop: Crop.Corn });
    const locust = born(w, EnemyKind.Locust, x, y);
    run(w, 3);
    expect(locust.state).toBe('eat');
    stick(w, x + 50, y);
    run(w, 1);
    expect(locust.state).toBe('walk');
    run(w, sec(3));
    expect(w.plots[3].stage).toBe(Stage.Growing);
    expect(Math.hypot(locust.x - x - 50, locust.y - y)).toBeLessThan(25);
  });

  it('stops what a wasp spits, which goes for it and not for whoever plays', () => {
    const w = playing(),
      p = w.players.get(0)!;
    Object.assign(p.mover, { x: 80, y: 90 });
    const wasp = born(w, EnemyKind.Wasp, 80, 0),
      lure = stick(w, 0, 0);
    let spat = 0;
    run(w, sec(3), () => {
      const spits = w.projectiles.filter(({ kind }) => kind === Shot.Spit);
      spat = Math.max(spat, spits.length);
      for (const s of spits) expect(s.vx).toBeLessThan(0);
    });
    expect(spat).toBe(1);
    expect(p.hp).toBe(100);
    expect(lure.life).toBe(DECOY.lasts - sec(3) - DECOY.bite);
    expect(wasp.hp).toBe(wasp.maxHp);
  });

  it('only calls parasites that are close, and the nearest one counts', () => {
    const w = playing();
    stick(w, 200, 60);
    stick(w, 200, -20);
    const near = born(w, EnemyKind.Tick, 200, 10),
      far = born(w, EnemyKind.Tick, 200 - DECOY.reach - 40, 60);
    run(w, 20);
    expect(near.y).toBeLessThan(5);
    expect(Math.hypot(far.x, far.y)).toBeLessThan(Math.hypot(200 - DECOY.reach - 40, 60) - 20);
  });

  it('pricks whoever bites it, who lets go of it, as the heart does; whoever threw it gets the credit', () => {
    const w = playing(),
      tick = born(w, EnemyKind.Tick, 224);
    stick(w, 200);
    while (tick.hp === tick.maxHp) w.step();
    expect(w.events).toContainEqual(expect.objectContaining({ type: Ev.Hit, target: EnemyKind.Tick }));
    expect(tick).toMatchObject({ hp: tick.maxHp - BRISTLES.damage, lastHitBy: 0 });
    const { x } = tick;
    run(w, 5);
    expect(tick.x).toBeGreaterThan(x + 15);
    const { kills } = w.players.get(0)!;
    while (w.enemies.includes(tick)) w.step();
    expect(w.players.get(0)!.kills).toBe(kills + 1);
  });

  it.each([
    [0, 30],
    [1, 20],
    [2, 10],
    [3, 0],
  ])(
    'bursts into thorns when its time is over, and the more it has been bitten the more it hurts: %i',
    (bites, left) => {
      const w = playing(),
        lure = stick(w, 100);
      gnaw(lure, bites);
      const near = born(w, EnemyKind.Tick, 100 + BURST.radius, 0),
        far = born(w, EnemyKind.Tick, 100 + BURST.radius + 20, 0);
      lure.life = 1;
      run(w, 1);
      expect(near.hp).toBe(left);
      expect(far.hp).toBe(30);
      expect(w.players.get(0)!.kills).toBe(left === 0 ? 1 : 0);
    },
  );

  it('is seen to swell before it bursts, however many bite it, and then no bite takes anything from it', () => {
    const lure = stick(playing(), 100);
    gnaw(lure, 50);
    expect(lure.life).toBe(DECOY.swells);
    const { damage } = lure;
    gnaw(lure, 3);
    expect(lure).toMatchObject({ life: DECOY.swells, damage });
  });

  it('means nothing to an awakened plant', () => {
    const w = playing();
    Object.assign(w.players.get(0)!.mover, { x: 0, y: 0 });
    const lure = stick(w, 130);
    const plant = born(w, EnemyKind.Pumpkin, 100);
    run(w, sec(1));
    expect(plant.x).toBeLessThan(80);
    expect(lure.life).toBe(DECOY.lasts - sec(1));
  });

  it('opens a nest that is next to it, for whoever threw it, and not one further away', () => {
    const w = playing();
    const nest = (x: number): Enemy => Object.assign(born(w, EnemyKind.Nest, x), { brood: 3 });
    const near = nest(100),
      far = nest(100 + 2 * DECOY.opens);
    stick(w, 110);
    run(w, 2);
    expect([near.state, far.state]).toEqual(['open', 'shut']);
    expect(w.players.get(0)!.kills).toBe(1);
    let most = 0;
    run(w, sec(3), () => {
      const out = w.enemies.filter(({ kind }) => ENEMIES[kind].family === 'parasite');
      most = Math.max(most, out.filter(({ x, y }) => Math.hypot(x - 110, y) < 25).length);
    });
    expect(most).toBeGreaterThan(0);
    expect(w.players.get(0)!.kills).toBeGreaterThan(0);
  });
});

describe('the beast that eats a turnip', () => {
  function fed(): World {
    const w = playing();
    w.stock[Crop.Turnip] = 1;
    Object.assign(w.players.get(0)!.mover, { x: MOUTH.x, y: MOUTH.y });
    w.food = 40;
    press(w, Btn.Interact);
    Object.assign(w.players.get(0)!.mover, { x: -260, y: 0 });
    return w;
  }

  it('hurts whoever bites its heart, who lets go, for a while; the bite takes the same', () => {
    const bitten = (w: World): { lost: number; tick: Enemy } => {
      const tick = born(w, EnemyKind.Tick, 24);
      while (!w.events.some(({ type }) => type === Ev.HeartHurt)) w.step();
      return { lost: 200 - w.beastHp, tick };
    };
    const plain = bitten(playing()),
      w = fed(),
      { bristles } = CROPS[Crop.Turnip].effect!;
    expect(w.bristling).toBe(bristles);
    const sharp = bitten(w);
    expect(sharp.lost).toBe(plain.lost);
    expect(plain.tick.maxHp - plain.tick.hp).toBe(0);
    expect(sharp.tick.maxHp - sharp.tick.hp).toBe(BRISTLES.damage);
    run(w, 10);
    expect(sharp.tick.x).toBeGreaterThan(40);
    w.enemies = [];
    run(w, bristles!);
    expect(w.bristling).toBe(0);
  });

  it('does not hurt a boss, and adds up only so far', () => {
    const w = fed();
    w.bristling = BEAST.bristlingMax;
    Object.assign(w, { beastHp: 1e5 });
    const boss = born(w, EnemyKind.NestQueen, 0, -30);
    Object.assign(boss, { state: 'gape', age: 0 });
    while (!w.events.some(({ type }) => type === Ev.HeartHurt)) w.step();
    expect(boss.hp).toBe(boss.maxHp);
    w.stock[Crop.Turnip] = 1;
    const p = w.players.get(0)!;
    Object.assign(p.mover, { x: MOUTH.x, y: MOUTH.y });
    Object.assign(w, { food: 40, bristling: BEAST.bristlingMax - 1 });
    p.interactCd = 0;
    press(w, Btn.Interact);
    expect(w.bristling).toBe(BEAST.bristlingMax);
    expect(decodeSnapshot(encodeSnapshot(w)).bristling).toBe(BEAST.bristlingMax);
  });
});

describe('an awakened turnip', () => {
  function chased(at = { x: 100, y: 40 }): { w: World; e: Enemy } {
    const w = playing();
    Object.assign(w.players.get(0)!.mover, at);
    return { w, e: born(w, EnemyKind.Turnip, 0, 40) };
  }
  const until = (w: World, e: Enemy, state: string): void => {
    for (let i = 0; e.state !== state; i++) {
      if (i > sec(8)) throw new Error(`it never gets to ${state}`);
      w.step();
    }
  };

  it('goes underground, where nothing touches it, and comes up under whoever stays', () => {
    const { w, e } = chased(),
      p = w.players.get(0)!;
    until(w, e, 'under');
    expect(w.targets()).toEqual([]);
    until(w, e, 'rise');
    expect(Math.hypot(e.x - 100, e.y - 40)).toBeLessThan(BURROW.under);
    expect(p.hp).toBe(100);
    until(w, e, 'snap');
    expect(p.hp).toBe(100 - ENEMIES[EnemyKind.Turnip].damage);
  });

  it('bites nobody who moves away in time, and is then dizzy for long enough to hit it', () => {
    const { w, e } = chased(),
      p = w.players.get(0)!;
    until(w, e, 'rise');
    p.mover.x += BURROW.radius + 2;
    until(w, e, 'dizzy');
    expect(p.hp).toBe(100);
    expect(w.targets()).toEqual([e]);
    const { x, y } = e;
    run(w, BURROW.dizzy - 1);
    expect(e).toMatchObject({ x, y, state: 'dizzy' });
    until(w, e, 'walk');
    run(w, BURROW.rests - 2);
    expect(e.state).toBe('walk');
  });

  it('comes up where it is when it runs out of breath, or there is nobody left', () => {
    const { w, e } = chased(),
      p = w.players.get(0)!;
    until(w, e, 'under');
    let ticks = 0;
    while (e.state === 'under') {
      p.mover.x = e.x + 90;
      w.step();
      ticks++;
    }
    expect(ticks).toBe(BURROW.lasts);
    const other = chased();
    until(other.w, other.e, 'under');
    other.w.players.get(0)!.downed = true;
    run(other.w, 1);
    expect(other.e.state).toBe('rise');
  });

  it('comes up as soon as it is beneath somebody, without running out of breath', () => {
    const { w, e } = chased({ x: 60, y: 40 });
    until(w, e, 'under');
    let ticks = 0;
    for (; e.state === 'under'; ticks++) w.step();
    expect(ticks).toBeLessThan(BURROW.lasts / 2);
  });

  it('hurts the parasites that are there when it comes up', () => {
    const { w, e } = chased();
    until(w, e, 'rise');
    const wasp = born(w, EnemyKind.Wasp, e.x + 10, e.y);
    wasp.hp = 100;
    until(w, e, 'snap');
    expect(wasp.hp).toBe(100 - BURROW.tramples);
  });
});

describe('the plant of a turnip', () => {
  const ripeFor = (biome: number): number => {
    const w = playing();
    Object.assign(w, { biome });
    Object.assign(w.plots[0], { stage: Stage.Ripe, crop: Crop.Turnip, t: 0 });
    let ticks = 0;
    while (w.plots[0].stage === Stage.Ripe) {
      Object.assign(w, { clock: 0, food: 50 });
      w.step();
      ticks++;
    }
    return ticks;
  };

  it('is ripe for a short while, which the volcano hardly shortens and the ice does not', () => {
    const { ripe, ripeAtLeast } = CROPS[Crop.Turnip];
    expect(ripeFor(Biome.Forest)).toBe(ripe);
    // It may take one more to add up to it.
    expect(ripeFor(Biome.Volcano) - ripeAtLeast!).toBeLessThanOrEqual(1);
    expect(ripeFor(Biome.Volcano)).toBeGreaterThanOrEqual(ripeAtLeast!);
    expect(ripeFor(Biome.Ice)).toBe(2 * ripe);
  });
});

it('nobody can ask for turnips yet, whatever their village has', () => {
  const seeds = [Crop.Corn, Crop.Chili, Crop.Turnip] as const;
  expect(canAskFor(seeds, RUINS)).toBe(false);
  const works = Object.fromEntries([0, 1, 2, 3, 4].map((id) => [id, { ...worksOf(RUINS, 0), level: 9 }]));
  expect(canAskFor(seeds, { ...RUINS, works })).toBe(false);
  expect(canAskFor(USUAL_SEEDS, RUINS)).toBe(true);
});
