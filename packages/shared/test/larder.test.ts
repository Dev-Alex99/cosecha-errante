import { describe, expect, it } from 'vitest';
import { BEAST, Crop, DAY_TICKS, World, sec, type CropKind } from '../src/index.ts';
import { isLate, meal } from './larder.ts';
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
    expect(gives(morning(200, { stock: [0, 8, 0] }))).toBeNull();
  });

  it('no es chile mientras hay a quien quemar, ni el que hace falta para disparar', () => {
    expect(gives(morning(61), {}, true)).toBe(Crop.Corn);
    expect(gives(morning(61, { stock: [2, 1, 0] }))).toBe(Crop.Corn);
  });

  it('es calabaza si está herida, y lo que haya si tiene hambre', () => {
    const stock = [6, 8, 1];
    expect(gives(morning(61, { stock, beastHp: BEAST.hp / 2 }))).toBe(Crop.Pumpkin);
    expect(gives(morning(200, { stock }))).not.toBe(Crop.Chili);
    expect(gives(morning(200, { stock: [0, 8, 0], food: 10 }))).toBe(Crop.Chili);
  });
});

it('quien nunca da chile da lo demás, aunque tenga hambre o vaya tarde', () => {
  const policy = { gives: 'mild' } as const;
  expect(gives(morning(61), policy)).toBe(Crop.Corn);
  expect(gives(morning(61, { stock: [0, 8, 1], food: 10 }), policy)).toBe(Crop.Pumpkin);
  expect(gives(morning(61, { stock: [0, 8, 0], food: 10 }), policy)).toBeNull();
});

it('va tarde si a su paso la noche cae con la meta a menos de otra noche', () => {
  const late = (left: number, change?: object): boolean => isLate(morning(left, change));
  expect([59, 61, 104, 106].map((left) => late(left))).toEqual([false, true, true, false]);
  // One chilli is not enough to arrive from there, and it goes on being late. With what lasts, it is.
  expect(late(70, { haste: sec(4) })).toBe(true);
  expect(late(60.5, { haste: sec(4) })).toBe(false);
  expect(late(61, { clock: DAY_TICKS / 2 })).toBe(true);
  expect(late(1, { food: 0 })).toBe(false);
});
