import { describe, expect, it } from 'vitest';
import {
  BEAST,
  Crop,
  DAY_TICKS,
  EnemyKind,
  Leg,
  OFFERED,
  UPGRADES,
  Upgrade,
  World,
  sec,
  type CropKind,
  type UpgradeId,
  storeOf,
} from '../src/index.ts';
import { choose, isLate, meal } from './larder.ts';
import { ADAPTIVE, type Policy } from './strategies.ts';

/** By day, a minute before the night: at its usual pace it walks 60 of the journey. */
function morning(left: number, change: object = {}): World {
  const w = new World(3);
  w.addPlayer(0);
  w.start();
  w.enemies = [];
  w.stock.splice(0, 3, 2, 8, 0);
  return Object.assign(w, { food: 60, distance: BEAST.journey - left }, change);
}
const gives = (w: World, policy: Partial<Policy> = {}, fighting = false): CropKind | null =>
  meal(w, { ...ADAPTIVE, ...policy }, fighting);

describe('lo que adaptativa da a la bestia', () => {
  it('es chile solo si va tarde para llegar antes de la noche, y si no lo guarda aunque sobre', () => {
    expect(gives(morning(61))).toBe(Crop.Chili);
    expect(gives(morning(59))).toBe(Crop.Corn);
    expect(gives(morning(200))).toBe(Crop.Corn);
    expect(gives(morning(200, { stock: storeOf(0, 8, 0) }))).toBeNull();
  });

  it('no es chile mientras hay a quien quemar, ni el que hace falta para disparar', () => {
    expect(gives(morning(61), {}, true)).toBe(Crop.Corn);
    expect(gives(morning(61, { stock: storeOf(2, 1, 0) }))).toBe(Crop.Corn);
  });

  it('es calabaza si está herida, y lo que haya si tiene hambre', () => {
    const stock = storeOf(6, 8, 1);
    expect(gives(morning(61, { stock, beastHp: BEAST.hp / 2 }))).toBe(Crop.Pumpkin);
    expect(gives(morning(200, { stock }))).not.toBe(Crop.Chili);
    expect(gives(morning(200, { stock: storeOf(0, 8, 0), food: 10 }))).toBe(Crop.Chili);
  });
});

it('quien nunca da chile da lo demás, aunque tenga hambre o vaya tarde', () => {
  const policy = { gives: 'mild' } as const;
  expect(gives(morning(61), policy)).toBe(Crop.Corn);
  expect(gives(morning(61, { stock: storeOf(0, 8, 1), food: 10 }), policy)).toBe(Crop.Pumpkin);
  expect(gives(morning(61, { stock: storeOf(0, 8, 0), food: 10 }), policy)).toBeNull();
});

it('va tarde si a su paso la noche cae antes de que llegue, y dándose prisa hasta entonces puede llegar', () => {
  const late = (left: number, change?: object): boolean => isLate(morning(left, change));
  expect([59, 61, 80, 81].map((left) => late(left))).toEqual([false, true, true, false]);
  // At the pass there is nowhere to hurry to.
  expect(late(61, { leg: Leg.Pass })).toBe(false);
  // One chilli is not enough to arrive from there, and it goes on being late. With what lasts, it is.
  expect(late(70, { haste: sec(4) })).toBe(true);
  expect(late(60.5, { haste: sec(4) })).toBe(false);
  expect(late(31, { clock: DAY_TICKS / 2 })).toBe(true);
  expect(late(61, { clock: DAY_TICKS / 2 })).toBe(false);
  expect(late(1, { food: 0 })).toBe(false);
});

describe('la mejora que elige cada uno', () => {
  const picks = (
    w: World,
    upgrades: Policy['upgrades'] = 'adapt',
    offer: UpgradeId[] = [...OFFERED],
    has: UpgradeId[] = [],
  ) => choose(w, { ...ADAPTIVE, upgrades }, Object.assign(w.players.get(0)!, { offer, upgrades: has }));
  const family = (id: UpgradeId | null): string | null => (id === null ? null : UPGRADES[id].family);
  const scarce = { stock: storeOf(0, 0, 0), food: 20 };

  it('es de la granja, que renta todos los días que quedan, y con dos de esas, un arma si muerden a la bestia', () => {
    const farm = [Upgrade.BigRation, Upgrade.Patience],
      left = OFFERED.filter((id) => !(farm as UpgradeId[]).includes(id));
    const third = (w: World, has: UpgradeId[] = farm): string | null => family(picks(w, 'adapt', left, has));
    const hurt = { ...scarce, beastHp: BEAST.hp / 2 };
    expect(third(morning(200, hurt), [])).toBe('farm');
    expect(third(morning(200, hurt), farm.slice(1))).toBe('farm');
    expect(third(morning(200, hurt))).toBe('weapon');
    expect(third(morning(200, scarce))).toBe('farm');
    const bitten = morning(200, scarce);
    bitten.spawnEnemy(EnemyKind.Tick, 20, 0);
    expect(third(bitten)).toBe('weapon');
  });

  it('es otra cuando no queda de las suyas, menos para quien solo quiere de una clase', () => {
    const only = [Upgrade.LongEmber];
    expect(picks(morning(200, scarce), 'adapt', only)).toBe(Upgrade.LongEmber);
    expect(picks(morning(200, scarce), 'farm', only)).toBeNull();
    expect(picks(morning(200), 'farm')).not.toBeNull();
    expect(family(picks(morning(200, scarce), 'weapon'))).toBe('weapon');
    expect(picks(morning(200), 'never')).toBeNull();
  });
});
