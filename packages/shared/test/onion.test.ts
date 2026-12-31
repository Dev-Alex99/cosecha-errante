import { describe, expect, it } from 'vitest';
import {
  Btn,
  CROPS,
  Crop,
  ENEMIES,
  EnemyKind,
  Ev,
  MOUTH,
  PLOTS,
  SOB,
  Shot,
  Stage,
  TEARS,
  Upgrade,
  World,
  computeStats,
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

  it('do nothing to a nest', () => {
    const w = playing();
    const nest = born(w, EnemyKind.Nest, 100);
    w.launch({ kind: Shot.Onion, owner: 0, x: 100, y: 0, vx: 0, vy: 0, life: 1, damage: TEARS.damage, hits: 1 });
    run(w, 20);
    expect([nest.hp, nest.state, nest.crying]).toEqual([nest.maxHp, 'shut', 0]);
  });

  it('slow down whoever crosses them, who goes on as before on the way out', () => {
    const w = playing();
    cry(w, 150, 0);
    const e = born(w, EnemyKind.Tick, 170);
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
    born(w, EnemyKind.Tick, 24);
    cry(w, PLOTS[3].x, PLOTS[3].y);
    Object.assign(w.plots[3], { stage: Stage.Growing, crop: Crop.Corn });
    const locust = born(w, EnemyKind.Locust, PLOTS[3].x, PLOTS[3].y);
    locust.state = 'eat';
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
    w.launch({ kind: Shot.Onion, owner: 0, x: 100, y: 0, vx: 0, vy: 0, life: 1, damage: 1, hits: 1 });
    run(w, 1);
    expect(w.projectiles[0].life).toBe(tearTicks);
  });

  describe('on a boss', () => {
    /** The ticks that each of so many clouds lasts on it, one after another. */
    function chain(w: World, boss: Enemy, count: number): number[] {
      return Array.from({ length: count }, () => {
        cry(w, boss.x, boss.y);
        let ticks = 0;
        for (; clouds(w) > 0; ticks++) {
          for (const s of w.projectiles) if (s.kind === Shot.Tears) Object.assign(s, { x: boss.x, y: boss.y });
          boss.hp = boss.maxHp;
          w.step();
        }
        return ticks;
      });
    }
    function facing(kind: EnemyKind): { w: World; boss: Enemy } {
      const w = playing();
      w.beastHp = 1e6;
      const boss = born(w, kind, 200);
      // While it comes up nothing touches it.
      while (!w.targets().includes(boss)) w.step();
      return { w, boss };
    }

    it('each cloud in a row lasts less, however many there are', () => {
      const { w, boss } = facing(EnemyKind.EmberColossus);
      const lasted = chain(w, boss, 12);
      expect(lasted[0]).toBeGreaterThan(sec(2.5));
      for (let i = 1; i < lasted.length; i++) expect(lasted[i]).toBeLessThanOrEqual(lasted[i - 1]);
      expect(lasted.at(-1)).toBeLessThan(sec(1));
    });

    it('two at the same time do not tire it twice as fast', () => {
      const { w, boss } = facing(EnemyKind.EmberColossus);
      cry(w, boss.x, boss.y);
      cry(w, boss.x, boss.y);
      run(w, 10);
      expect(boss.wept).toBe(10);
    });

    it('forgets them after a while', () => {
      const { w, boss } = facing(EnemyKind.EmberColossus);
      const [first] = chain(w, boss, 4);
      run(w, sec(40));
      expect(chain(w, boss, 1)[0]).toBeGreaterThan(first * 0.9);
    });

    it('only slows it down: its blows go on', () => {
      const { w, boss } = facing(EnemyKind.EmberColossus);
      boss.cooldown = 0;
      cry(w, boss.x, boss.y);
      const { x, y } = boss;
      run(w, 1);
      expect(boss.cooldown).toBe(0);
      const step = Math.hypot(x - boss.x, y - boss.y) * sec(1);
      expect(step).toBeCloseTo(ENEMIES[boss.kind].speed * TEARS.boss);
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
    w.plots.forEach((plot) => Object.assign(plot, { stage: Stage.Dry, crop: Crop.Chili, patience: 1 }));
    eat(w);
    const wet = w.plots.flatMap(({ stage }, i) => (stage === Stage.Growing ? i : []));
    expect(wet).toHaveLength(waters);
    expect(waters).toBeLessThan(w.plots.length / 2);
    const far = (i: number): number => Math.hypot(PLOTS[i].x, PLOTS[i].y);
    const dry = w.plots.flatMap(({ stage }, i) => (stage === Stage.Dry ? i : []));
    expect(Math.max(...wet.map(far))).toBeLessThanOrEqual(Math.min(...dry.map(far)));
    const said = w.events.filter(({ type }) => type === Ev.Weep);
    expect(new Set(said.map(({ x, y, a }) => `${x} ${y} ${a}`))).toEqual(
      new Set(wet.map((i) => `${PLOTS[i].x} ${PLOTS[i].y} ${Crop.Chili}`)),
    );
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

  it('what it cries is not what the players throw: it does not slow them nor anybody', () => {
    const w = playing();
    const tick = born(w, EnemyKind.Tick, 100);
    w.launch({ kind: Shot.Sob, owner: 15, x: 100, y: 0, vx: 0, vy: 0, life: 60, damage: 5, hits: 1 });
    run(w, 5);
    expect(tick.crying).toBe(0);
  });
});
