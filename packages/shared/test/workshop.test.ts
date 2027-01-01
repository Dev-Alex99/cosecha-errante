import { describe, expect, it } from 'vitest';
import {
  Btn,
  BUILDINGS,
  Building,
  CHILI_CONE,
  CROPS,
  Crop,
  EnemyKind,
  Leg,
  OFFERED,
  PEBBLE,
  PLAYER,
  RUINS,
  SAP,
  Shot,
  Stage,
  readSaved,
  savedOf,
  UPGRADES,
  USUAL_SEEDS,
  Upgrade,
  World,
  computeShell,
  computeStats,
  decodeSnapshot,
  encodeSnapshot,
  sec,
  type CropKind,
  type Enemy,
  type UpgradeId,
  type Village,
} from '../src/index.ts';
import { offerUpgrade } from '../src/systems/sap.ts';

const { SlowFire, OakSling, LongEmber } = Upgrade;
const forged = (level: number): Village => ({
  ...RUINS,
  works: { [Building.Workshop]: { level, given: [], relic: false } },
});
const CRAFTED = OFFERED.filter((id) => UPGRADES[id].crafted !== undefined);

/** Nobody to fight, a full store, and a player with those upgrades who looks to the right. */
function playing(level: number, ...upgrades: UpgradeId[]): World {
  const w = new World(3);
  w.addPlayer(0);
  w.setVillage(forged(level));
  w.start();
  w.enemies = [];
  w.stock.fill(5);
  const p = w.players.get(0)!;
  p.upgrades = upgrades;
  Object.assign(p.mover, { x: -100, y: 60 });
  return w;
}
let seq = 0;
function use(w: World, buttons: number, crop: CropKind = Crop.Chili, ticks = 1): void {
  for (let i = 0; i < ticks; i++) {
    w.applyInput(0, { seq: ++seq, mx: 0, my: 0, ax: 100, ay: 60, buttons, crop });
    w.step();
  }
}
/** Every offer that comes out for whoever has those, in many games. */
function offers(level: number, has: readonly UpgradeId[] = [], seeds = USUAL_SEEDS): UpgradeId[][] {
  const w = playing(level, ...has),
    p = w.players.get(0)!;
  w.seeds = seeds;
  w.sap = SAP.opens.at(-1)!;
  return Array.from({ length: 200 }, () => {
    p.offer = [];
    offerUpgrade(w, p);
    return p.offer;
  });
}
const enemy = (w: World, kind: EnemyKind, x: number): Enemy => w.spawnEnemy(kind, x, 60)!;

it('a saved plot remembers whether it grows wild, and one of before the workshop does not', () => {
  const w = playing(1);
  Object.assign(w, { leg: Leg.Village });
  Object.assign(w.plots[2], { stage: Stage.Growing, wild: true });
  const saved = JSON.parse(JSON.stringify(savedOf(w)));
  const wild = (): unknown[] => readSaved(saved)!.journey!.plots.map((plot) => plot.wild);
  expect(wild()).toEqual(w.plots.map((_, i) => i === 2));
  for (const plot of saved.journey.plots) delete plot.wild;
  expect(wild()).toEqual(w.plots.map(() => false));
});

it('asks for more of everything to make the second half of them', () => {
  const { Corn, Chili, Pumpkin } = Crop;
  expect(BUILDINGS[Building.Workshop].levels.map(({ needs }) => [needs[Corn], needs[Chili], needs[Pumpkin]])).toEqual([
    [5, 3, 1],
    [7, 5, 2],
  ]);
});

describe('what the workshop makes', () => {
  it('is not offered until it stands, and then one at most, with some of the usual ones next to it', () => {
    expect(computeShell([], forged(0)).crafts).toBe(0);
    expect(
      offers(0)
        .flat()
        .filter((id) => CRAFTED.includes(id)),
    ).toEqual([]);
    const levelled = (level: number): UpgradeId[] => CRAFTED.filter((id) => UPGRADES[id].crafted! <= level);
    expect(levelled(1)).toHaveLength(4);
    expect(levelled(2)).toHaveLength(7);
    // Nobody carries onions here.
    const usual = OFFERED.filter((id) => id !== Upgrade.LongCry);
    expect(new Set(offers(1).flat())).toEqual(new Set(usual.filter((id) => (UPGRADES[id].crafted ?? 0) <= 1)));
    const all = offers(2),
      many = all.map((offer) => offer.filter((id) => CRAFTED.includes(id)).length);
    expect(new Set(many)).toEqual(new Set([0, 1]));
    expect(all.every(({ length }) => length === SAP.choices)).toBe(true);
    expect(new Set(all.flat())).toEqual(new Set(usual));
  });

  it('stops being offered to whoever has one', () => {
    const most = [SlowFire],
      crafted = (has: readonly UpgradeId[]): UpgradeId[] =>
        offers(2, has)
          .flat()
          .filter((id) => CRAFTED.includes(id));
    expect(crafted([])).not.toEqual([]);
    expect(crafted(most)).toEqual([]);
    // Nor to whoever had more from before, and they still have something to choose from.
    expect(crafted([...most, Upgrade.WildSeed])).toEqual([]);
    expect(offers(2, most).every(({ length }) => length === SAP.choices)).toBe(true);
    // Whoever asks for it all the same gets nothing.
    const w = playing(2, ...most),
      p = w.players.get(0)!;
    w.sap = SAP.opens.at(-1)!;
    offerUpgrade(w, p);
    w.takeUpgrade(0, Upgrade.WildSeed);
    expect(p.upgrades).toEqual(most);
    w.takeUpgrade(0, p.offer[0]);
    expect(p.upgrades).toHaveLength(most.length + 1);
  });

  it('is offered next to that of the onion, to whoever carries it', () => {
    const all = offers(2, [], [Crop.Corn, Crop.Chili, Crop.Onion]);
    for (const id of CRAFTED.filter((id) => UPGRADES[id].crop !== Crop.Pumpkin))
      expect(all.some((offer) => offer.includes(id) && offer.includes(Upgrade.LongCry))).toBe(true);
    expect(all.flat()).not.toContain(Upgrade.HeavyPulp);
  });

  it('gives something and takes something, all of it', () => {
    const base = computeStats([]);
    /** Of these, less is better. */
    const waits = new Set<string>(['dashCooldown', 'fireCooldown', 'useCooldown', 'wick']);
    // What these take is not a number of whoever has them, but in the plant that wakes up, in the food and in how they walk (crafts.test.ts).
    const { WildSeed, Seasoning, Barrow } = Upgrade;
    for (const id of CRAFTED.filter((one) => one !== WildSeed && one !== Seasoning && one !== Barrow)) {
      const changes = Object.entries(computeStats([id])).flatMap(([name, value]) => {
        const by = value - base[name as keyof typeof base];
        return by === 0 ? [] : [by > 0 !== waits.has(name)];
      });
      expect({ id, changes: new Set(changes) }).toEqual({ id, changes: new Set([true, false]) });
    }
  });
});

describe('slow fire', () => {
  it('hits half as hard and burns four times as long: one unit does more, and later', () => {
    const lost = (upgrades: UpgradeId[], seconds: number): number => {
      const w = playing(1, ...upgrades),
        e = Object.assign(enemy(w, EnemyKind.Pumpkin, -60), { hp: 900, maxHp: 900 });
      use(w, Btn.Use);
      for (let i = 0; i < sec(seconds); i++) {
        Object.assign(e, { x: -60, y: 60 });
        w.step();
      }
      return 900 - e.hp;
    };
    expect(lost([SlowFire], 1)).toBeLessThan(lost([], 1));
    expect(lost([SlowFire], 8)).toBeGreaterThan(lost([], 8) * 1.3);
  });

  it('is seen as embers by everybody, until another flame that burns for as long', () => {
    const w = playing(1, SlowFire),
      e = Object.assign(enemy(w, EnemyKind.Tick, -60), { hp: 900, maxHp: 900 });
    const seen = (): { burning: boolean; embers: boolean } => {
      const { burning, embers } = decodeSnapshot(encodeSnapshot(w)).enemies.get(e.id)!;
      return { burning, embers };
    };
    expect(seen()).toEqual({ burning: false, embers: false });
    use(w, Btn.Use);
    expect(seen()).toEqual({ burning: true, embers: true });
    // The usual one burns for less: what was there goes on.
    w.players.get(0)!.upgrades = [];
    w.players.get(0)!.mover.useCd = 0;
    Object.assign(e, { x: -60, y: 60 });
    use(w, Btn.Use);
    expect(seen()).toEqual({ burning: true, embers: true });
    e.burn = sec(1);
    w.players.get(0)!.mover.useCd = 0;
    Object.assign(e, { x: -60, y: 60 });
    use(w, Btn.Use);
    expect(seen()).toEqual({ burning: true, embers: false });
    e.burn = 0;
    expect(seen()).toEqual({ burning: false, embers: false });
  });

  it('is seen to go out in its last two seconds, and the usual fire is not', () => {
    const w = playing(1, SlowFire),
      e = Object.assign(enemy(w, EnemyKind.Tick, -60), { hp: 900, maxHp: 900 });
    const fades = (burn: number, embers: boolean): boolean => {
      Object.assign(e, { burn, embers });
      return decodeSnapshot(encodeSnapshot(w)).enemies.get(e.id)!.fades;
    };
    expect([fades(sec(2) + 1, true), fades(sec(2), true), fades(1, true)]).toEqual([false, true, true]);
    expect([fades(0, true), fades(1, false)]).toEqual([false, false]);
  });

  it('passes to whoever touches one who burns, for what it had left, and neither to a nest nor from the usual flame', () => {
    const touching = (...upgrades: UpgradeId[]): number[] => {
      const w = playing(1, ...upgrades);
      const [lit, near, far, nest] = [
        enemy(w, EnemyKind.Tick, -60),
        enemy(w, EnemyKind.Tick, 40),
        enemy(w, EnemyKind.Tick, 120),
        enemy(w, EnemyKind.Nest, 60),
      ];
      use(w, Btn.Use);
      // Only the first one was within reach of the flame.
      expect([near.burn, far.burn, nest.burn]).toEqual([0, 0, 0]);
      for (let i = 0; i < 10; i++) {
        Object.assign(lit, { x: 45, y: 60, hp: 90 });
        Object.assign(near, { x: 50, y: 60, hp: 90 });
        Object.assign(far, { x: 120, y: 60 });
        w.step();
      }
      expect([far.burn, nest.burn]).toEqual([0, 0]);
      expect(near.burn === 0 || Math.abs(near.burn - lit.burn) <= 1).toBe(true);
      expect(near.embers).toBe(near.burn > 0);
      return [near.burn, near.lastHitBy];
    };
    const [burn, by] = touching(SlowFire);
    expect(burn).toBeGreaterThan(sec(4));
    expect(by).toBe(0);
    expect(touching()[0]).toBe(0);
  });

  it('does not start again on whoever already burns, is not passed as it goes out, and only now and then', () => {
    const w = playing(1),
      [lit, near] = [enemy(w, EnemyKind.Tick, 40), enemy(w, EnemyKind.Tick, 50)];
    const step = (burn: number, other: number): Pick<Enemy, 'burn' | 'embers' | 'lastHitBy'> => {
      Object.assign(lit, { x: 40, y: 60, hp: 90, burn, embers: true, lastHitBy: 0 });
      Object.assign(near, { x: 50, y: 60, hp: 90, burn: other, embers: false, lastHitBy: 3 });
      w.step();
      const { embers, lastHitBy } = near;
      return { burn: near.burn, embers, lastHitBy };
    };
    // It passes once in five ticks: this one is, and the next is not.
    expect(step(101, 0)).toEqual({ burn: 99, embers: true, lastHitBy: 0 });
    expect(step(102, 0)).toEqual({ burn: 0, embers: false, lastHitBy: 3 });
    expect(step(101, 21)).toEqual({ burn: 20, embers: false, lastHitBy: 3 });
    expect(step(1, 0)).toEqual({ burn: 0, embers: false, lastHitBy: 3 });
  });

  it('a nest burns as it always has: it takes two, and the usual flame breaks it alone', () => {
    const flames = (...upgrades: UpgradeId[]): number => {
      const w = playing(1, ...upgrades),
        nest = enemy(w, EnemyKind.Nest, -60);
      nest.brood = 4;
      for (let n = 1; n <= 5; n++) {
        w.players.get(0)!.mover.useCd = 0;
        use(w, Btn.Use);
        // Nor is the ember that lasts longer cut short by it.
        const { burnTicks } = upgrades.includes(LongEmber) ? computeStats([LongEmber]) : CHILI_CONE;
        expect(nest.burn).toBeGreaterThan(burnTicks - 2);
        expect(nest.burn).toBeLessThanOrEqual(burnTicks);
        for (let i = 0; i < CHILI_CONE.burnTicks + 1; i++) w.step();
        if (nest.hp <= 0 || nest.state === 'open') return n;
      }
      return Infinity;
    };
    expect([flames(), flames(LongEmber), flames(SlowFire)]).toEqual([1, 1, 2]);
  });

  it('and the ember that lasts longer are never offered to the same player', () => {
    for (const [has, other] of [
      [SlowFire, LongEmber],
      [LongEmber, SlowFire],
    ])
      expect(offers(1, [has]).flat()).not.toContain(other);
  });
});

describe('the oak sling', () => {
  it('fires stones that hit harder and are told apart, and its owner waits two and a half times as long between two crops', () => {
    const fire = (...upgrades: UpgradeId[]) => {
      const w = playing(1, ...upgrades);
      use(w, Btn.Fire);
      const [{ kind, damage }] = w.projectiles;
      const before = w.stock[Crop.Corn];
      use(w, Btn.Use, Crop.Corn, PLAYER.useCooldown * 5);
      return { kind, damage, used: before - w.stock[Crop.Corn] };
    };
    expect(fire()).toEqual({ kind: Shot.Pebble, damage: PEBBLE.damage, used: 5 });
    expect(fire(OakSling)).toEqual({ kind: Shot.OakStone, damage: 7, used: 2 });
  });

  it('takes a bit longer between two stones: they do more all the same, but not by much', () => {
    const [one, other] = [computeStats([]), computeStats([OakSling])];
    const each = ({ stoneDamage, fireCooldown }: typeof one): number => stoneDamage / fireCooldown;
    expect(other.fireCooldown).toBeGreaterThan(one.fireCooldown);
    expect(each(other) / each(one)).toBeGreaterThan(1);
    expect(each(other) / each(one)).toBeLessThan(1.15);
  });

  it('still bounces off a nest', () => {
    const w = playing(1, OakSling),
      nest = enemy(w, EnemyKind.Nest, -70);
    use(w, Btn.Fire, Crop.Corn, sec(1));
    expect(nest.hp).toBe(nest.maxHp);
  });
});

it('the crop of each one is the one that it changes', () => {
  expect(UPGRADES[SlowFire].crop).toBe(Crop.Chili);
  expect(CROPS[Crop.Chili].weapon).toBe('Llamarada');
  expect(UPGRADES[OakSling].crop).toBeUndefined();
});
