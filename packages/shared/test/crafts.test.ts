import { describe, expect, it } from 'vitest';
import {
  BEAST,
  BOMB,
  Btn,
  Building,
  CORN_SHOT,
  CROPS,
  Crop,
  EnemyKind,
  Ev,
  MOUTH,
  PLOTS,
  RUINS,
  Shot,
  Stage,
  TEARS,
  UPGRADES,
  Upgrade,
  World,
  computeStats,
  decodeSnapshot,
  encodeSnapshot,
  sec,
  type CropKind,
  type Enemy,
  type UpgradeId,
  SHOTS,
  foodOf,
} from '../src/index.ts';

// The second batch of the workshop: the row, the wick, what grows wild, what is seasoned and what the tears water.

const { TightCob, WickPumpkin, WildSeed, Seasoning, WaterTears, Patience, HardGrain, HeavyPulp, GoodHand } = Upgrade;

function playing(...upgrades: UpgradeId[]): World {
  const w = new World(3);
  w.addPlayer(0);
  w.setVillage({ ...RUINS, works: { [Building.Workshop]: { level: 2, given: [], relic: false } } });
  w.start();
  w.enemies = [];
  w.stock.fill(5);
  const p = w.players.get(0)!;
  p.upgrades = upgrades;
  Object.assign(p.mover, { x: -160, y: 60 });
  return w;
}
let seq = 0;
function press(w: World, buttons: number, crop: CropKind, ticks = 1): number[] {
  const events: number[] = [];
  for (let i = 0; i < ticks; i++) {
    w.applyInput(0, { seq: ++seq, mx: 0, my: 0, ax: 100, ay: 60, buttons: i === 0 ? buttons : 0, crop });
    w.step();
    events.push(...w.events.map(({ type }) => type));
  }
  return events;
}
const still = (w: World, kind: EnemyKind, x: number, y = 60): Enemy =>
  Object.assign(w.spawnEnemy(kind, x, y)!, { hp: 900, maxHp: 900 });
/** They stay where they are. */
function hold(w: World, ticks: number, crop: CropKind, all: readonly Enemy[]): void {
  const places = all.map(({ x, y }) => ({ x, y }));
  for (let i = 0; i < ticks; i++) {
    all.forEach((e, n) => Object.assign(e, places[n]));
    press(w, i === 0 ? Btn.Use : 0, crop);
  }
}

describe('a tight cob', () => {
  it('sends all its grains to whoever is in front, further and harder, and none to the sides', () => {
    const lost = (x: number, y: number, ...upgrades: UpgradeId[]): number => {
      const w = playing(...upgrades),
        e = still(w, EnemyKind.Tick, x, y);
      hold(w, 30, Crop.Corn, [e]);
      return 900 - e.hp;
    };
    const all = Math.round(CORN_SHOT.damage * 1.25) * CORN_SHOT.pellets;
    expect(lost(-20, 60, TightCob)).toBe(all);
    expect(lost(-20, 60)).toBeLessThan(all);
    // The usual one gets as far as 190.
    expect([lost(60, 60), lost(60, 60, TightCob) > 0]).toEqual([0, true]);
    expect([lost(-60, 38) > 0, lost(-60, 38, TightCob)]).toEqual([true, 0]);
  });

  it('goes in a row: the last grain is behind the first, and with a harder one they go through', () => {
    const w = playing(TightCob, HardGrain);
    press(w, Btn.Use, Crop.Corn, 8);
    const xs = w.projectiles.map(({ x }) => x);
    expect(w.projectiles.every(({ kind }) => kind === Shot.RowKernel)).toBe(true);
    expect(xs).toEqual(xs.toSorted((a, b) => b - a));
    expect(xs[0] - xs.at(-1)!).toBeGreaterThan(10);
    expect(w.projectiles.filter(({ hits }) => hits > 1)).toHaveLength(CORN_SHOT.core);
    expect(SHOTS[Shot.RowKernel].keeps).toBe(SHOTS[Shot.HardKernel].keeps);
  });
});

describe('a pumpkin with a wick', () => {
  const bursts = (...upgrades: UpgradeId[]): number => {
    const w = playing(...upgrades);
    press(w, Btn.Use, Crop.Pumpkin);
    for (let i = 1; i < 200; i++) if (press(w, 0, Crop.Pumpkin).includes(Ev.Boom)) return i;
    return Infinity;
  };
  it('waits where it fell, where everybody sees it, and reaches further', () => {
    expect(bursts(WickPumpkin) - bursts()).toBe(sec(0.7));
    const w = playing(WickPumpkin);
    press(w, Btn.Use, Crop.Pumpkin, BOMB.flight + 5);
    const [lying] = [...decodeSnapshot(encodeSnapshot(w)).shots.values()];
    expect(lying).toMatchObject({ kind: Shot.Wick, x: -160 + BOMB.range, y: 60 });
    const near = still(w, EnemyKind.Tick, lying.x + BOMB.radius + 14),
      far = still(w, EnemyKind.Tick, lying.x + BOMB.radius * 1.4 + 20);
    for (let i = 0; i < sec(0.7); i++) {
      Object.assign(near, { x: lying.x + BOMB.radius + 14, y: 60 });
      Object.assign(far, { x: lying.x + BOMB.radius * 1.4 + 20, y: 60 });
      press(w, 0, Crop.Pumpkin);
    }
    expect([900 - near.hp, 900 - far.hp]).toEqual([80, 0]);
  });

  it.each([
    [WickPumpkin, 1, 1.4],
    [WickPumpkin, BOMB.flight + 3, 1.4],
    [HeavyPulp, 1, 1.2],
  ])('does what it promised if whoever threw it goes meanwhile: %i after %i ticks', (upgrade, after, wider) => {
    const w = playing(upgrade);
    press(w, Btn.Use, Crop.Pumpkin, after);
    const wait = BOMB.flight + computeStats([upgrade]).wick,
      far = still(w, EnemyKind.Tick, -160 + BOMB.range + BOMB.radius * wider + 3),
      { x } = far;
    w.removePlayer(0);
    let ticks = after;
    for (; far.hp === 900 && ticks < 99; ticks++) {
      Object.assign(far, { x, y: 60 });
      w.step();
    }
    expect([ticks, 900 - far.hp]).toEqual([
      upgrade === WickPumpkin ? wait : BOMB.flight,
      computeStats([upgrade]).bombDamage,
    ]);
  });

  it('touches nobody while it waits', () => {
    const w = playing(WickPumpkin),
      e = still(w, EnemyKind.Tick, -160 + BOMB.range);
    hold(w, BOMB.flight + sec(0.5), Crop.Pumpkin, [e]);
    expect(e.hp).toBe(900);
  });
});

describe('what grows wild', () => {
  const at = (i: number, w: World): void => void Object.assign(w.players.get(0)!.mover, PLOTS[i]);
  function watered(...upgrades: UpgradeId[]): World {
    const w = playing(...upgrades);
    Object.assign(w.plots[0], { stage: Stage.Dry, crop: Crop.Pumpkin });
    at(0, w);
    press(w, Btn.Interact, Crop.Corn);
    expect(w.plots[0].stage).toBe(Stage.Growing);
    return w;
  }
  const wakes = (w: World): Enemy => {
    Object.assign(w.plots[0], { stage: Stage.Restless, t: CROPS[Crop.Pumpkin].restless });
    Object.assign(w.players.get(0)!.mover, { x: -160, y: 60 });
    press(w, 0, Crop.Corn);
    return w.enemies[0];
  };
  const pulled = (w: World, stage: number): number => {
    Object.assign(w.plots[0], { stage, t: 0 });
    w.stock.fill(1);
    const before = w.stock[Crop.Pumpkin];
    w.players.get(0)!.interactCd = 0;
    press(w, Btn.Interact, Crop.Corn);
    return w.stock[Crop.Pumpkin] - before;
  };

  it('gives two more, but only if it is pulled out restless, and to whoever does it', () => {
    expect([pulled(watered(), Stage.Restless), pulled(watered(WildSeed), Stage.Restless)]).toEqual([2, 4]);
    expect([pulled(watered(), Stage.Ripe), pulled(watered(WildSeed), Stage.Ripe)]).toEqual([1, 1]);
    const w = watered(WildSeed);
    w.players.get(0)!.upgrades = [];
    expect(pulled(w, Stage.Restless)).toBe(4);
    // And nothing of it is left for the next plant.
    expect(w.plots[0].wild).toBe(false);
  });

  it('only if it was watered: what whoever has it plants is a plant like any other until then', () => {
    const w = playing(WildSeed, Patience);
    at(0, w);
    press(w, Btn.Interact, Crop.Corn);
    expect(w.plots[0]).toMatchObject({ stage: Stage.Dry, wild: false, patience: 1 });
  });

  it('has half as much life again if it wakes up, and its thorns say so', () => {
    const [usual, wild] = [wakes(watered()), wakes(watered(WildSeed))];
    expect([wild.hp, wild.maxHp]).toEqual([usual.hp * 1.5, usual.maxHp * 1.5]);
    expect([usual.thorns, wild.thorns]).toEqual([false, true]);
  });

  it('is told to everybody, on its plot and once it has woken up', () => {
    const w = watered(WildSeed);
    expect(decodeSnapshot(encodeSnapshot(w)).plots.map(({ wild }) => wild)).toEqual(w.plots.map((_, i) => i === 0));
    const e = wakes(w),
      tick = w.spawnEnemy(EnemyKind.Tick, 0, 0)!;
    const { enemies, plots } = decodeSnapshot(encodeSnapshot(w));
    expect([enemies.get(e.id)!.thorns, enemies.get(tick.id)!.thorns, plots[0].wild]).toEqual([true, false, false]);
    expect(enemies.get(tick.id)!.state).toBe('walk');
    const usual = watered(),
      other = wakes(usual);
    expect(decodeSnapshot(encodeSnapshot(usual)).enemies.get(other.id)!.thorns).toBe(false);
  });
});

describe('what is seasoned', () => {
  function feed(crop: CropKind, ...upgrades: UpgradeId[]) {
    const w = playing(...upgrades);
    Object.assign(w, { food: 20, beastHp: 50, haste: 0 });
    Object.assign(w.players.get(0)!.mover, { x: MOUTH.x, y: MOUTH.y });
    const events = press(w, Btn.Interact, crop);
    return {
      food: Math.round(w.food - 20),
      haste: w.haste,
      hp: Math.round(w.beastHp - 50),
      spiced: events.includes(Ev.Spice),
    };
  }
  it('does three times as much to the beast, and feeds less', () => {
    const [chili, hot] = [feed(Crop.Chili), feed(Crop.Chili, Seasoning)];
    expect(hot.food).toBeLessThanOrEqual(Math.ceil(chili.food * 0.85));
    expect(hot.haste).toBeGreaterThan(chili.haste * 2.9);
    const [pumpkin, sweet] = [feed(Crop.Pumpkin), feed(Crop.Pumpkin, Seasoning)];
    expect(foodOf(Crop.Pumpkin, computeStats([Seasoning]))).toBeCloseTo(CROPS[Crop.Pumpkin].food * 0.85);
    expect([pumpkin.hp, sweet.hp]).toEqual([4, 12]);
    expect([chili.spiced, hot.spiced, sweet.spiced]).toEqual([false, true, true]);
  });

  it('corn has nothing to be doubled, and nothing of it is taken either', () => {
    expect(feed(Crop.Corn, Seasoning)).toEqual(feed(Crop.Corn));
  });

  it('never leaves the beast over what it can have', () => {
    const w = playing(Seasoning);
    Object.assign(w, { food: 20, beastHp: BEAST.hp - 1, haste: BEAST.hasteMax - 1 });
    Object.assign(w.players.get(0)!.mover, { x: MOUTH.x, y: MOUTH.y });
    press(w, Btn.Interact, Crop.Pumpkin);
    expect(w.beastHp).toBeLessThanOrEqual(BEAST.hp);
    w.players.get(0)!.interactCd = 0;
    press(w, Btn.Interact, Crop.Chili);
    expect(w.haste).toBeLessThanOrEqual(BEAST.hasteMax);
  });
});

it('those that change the same number say so, and nobody has both', () => {
  expect([UPGRADES[WickPumpkin].against, UPGRADES[WildSeed].against]).toEqual([HeavyPulp, GoodHand]);
  expect(UPGRADES[WickPumpkin].crop).toBe(Crop.Pumpkin);
  expect(computeStats([WickPumpkin]).bombRadius).toBeCloseTo(BOMB.radius * 1.4);
});

describe('tears that water', () => {
  const BED = [6, 7, 8] as const;
  /** An onion thrown at a bed that is dry, and what is in it once the tears have gone. */
  function cry(...upgrades: UpgradeId[]): { w: World; ticks: number; rained: number } {
    const w = playing(...upgrades);
    w.seeds = [Crop.Corn, Crop.Chili, Crop.Onion];
    for (const i of [...BED, 0]) Object.assign(w.plots[i], { stage: Stage.Dry, crop: Crop.Corn, t: 0 });
    Object.assign(w.players.get(0)!.mover, { x: PLOTS[7].x + 60, y: PLOTS[7].y });
    w.applyInput(0, { seq: ++seq, mx: 0, my: 0, ax: PLOTS[7].x, ay: PLOTS[7].y, buttons: Btn.Use, crop: Crop.Onion });
    let ticks = 0;
    for (let i = 0; i < TEARS.flight + TEARS.lasts + 5; i++) {
      w.step();
      if (w.projectiles.some(({ kind }) => kind === Shot.Tears || kind === Shot.WaterTears)) ticks++;
    }
    return { w, ticks, rained: w.events.filter(({ type }) => type === Ev.Weep).length };
  }

  it('water every dry plot of the bed under them, once, and are gone in half the time', () => {
    const { w, ticks, rained } = cry(WaterTears);
    expect(BED.map((i) => w.plots[i].stage)).toEqual(BED.map(() => Stage.Growing));
    // Since they fell.
    expect(new Set(BED.map((i) => w.plots[i].t)).size).toBe(1);
    expect(w.plots[6].t).toBeGreaterThan(TEARS.lasts * 0.9);
    expect([rained, w.plots[0].stage]).toEqual([3, Stage.Dry]);
    expect(ticks).toBe(TEARS.lasts / 2);
    expect(w.tale().players[0].deeds.watered).toBe(3);

    const usual = cry();
    expect(usual.w.plots[7].stage).toBe(Stage.Dry);
    expect([usual.ticks, usual.rained]).toEqual([TEARS.lasts, 0]);
  });

  it('water as whoever throws them: it waits for longer, or grows wild', () => {
    expect(cry(WaterTears).w.plots[7]).toMatchObject({ patience: 1, wild: false });
    expect(cry(WaterTears, Patience).w.plots[7].patience).toBe(computeStats([Patience]).patience);
    expect(cry(WaterTears, WildSeed).w.plots[7].wild).toBe(true);
  });

  it('do nothing to a plot under the ice', () => {
    const w = playing(WaterTears);
    Object.assign(w.plots[7], { stage: Stage.Dry, frozen: true });
    const { x, y } = PLOTS[7];
    w.launch({ kind: Shot.WaterTears, owner: 0, x, y, vx: 0, vy: 0, life: 30, damage: 0, hits: 1 });
    w.step();
    expect(w.plots[7]).toMatchObject({ stage: Stage.Dry, frozen: true });
  });

  it('hold whoever is in them as the usual ones', () => {
    const w = playing(WaterTears),
      e = still(w, EnemyKind.Tick, 100);
    w.launch({ kind: Shot.WaterTears, owner: 0, x: 100, y: 60, vx: 0, vy: 0, life: 30, damage: 0, hits: 1 });
    w.step();
    expect(e.crying).toBeGreaterThan(0);
    expect(e.hp).toBeLessThan(900);
  });
});
