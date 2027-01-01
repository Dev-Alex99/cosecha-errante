import { describe, expect, it, vi } from 'vitest';
import {
  BARN,
  Crop,
  Ev,
  PICKUP,
  Stage,
  World,
  decodeSnapshot,
  encodeSnapshot,
  type CropKind,
  storeOf,
} from '../src/index.ts';
import { SCENARIOS, buildWorld } from '../src/scenarios.ts';

/** Everybody far from what falls, and nothing on the ground. */
function playing(players = 1): World {
  const w = new World(7);
  for (let id = 0; id < players; id++) w.addPlayer(id);
  w.start();
  Object.assign(w, { enemies: [], pickups: [], stock: storeOf(0, 0, 0) });
  for (const { mover } of w.players.values()) Object.assign(mover, { x: -200, y: 0 });
  return w;
}
function run(w: World, ticks: number): void {
  for (let i = 0; i < ticks; i++) w.step();
}
/** All of them on the same spot: without chance, where each one falls does not change. */
function drop(w: World, crop: CropKind, units: number, x = 100, y = 0): void {
  const still = vi.spyOn(w, 'random').mockReturnValue(0.5);
  for (let i = 0; i < units; i++) w.dropPickup(crop, x, y);
  still.mockRestore();
}
const heaps = (w: World): number[][] => w.pickups.map(({ crop, lives }) => [crop, lives.length]);
const goTo = (w: World, { x, y }: { x: number; y: number }): void =>
  void Object.assign(w.players.get(0)!.mover, { x, y });

describe('lo que dejó un jefe', () => {
  const left = (id: number, x: number, lives = [PICKUP.life]) => ({ id, crop: Crop.Corn, x, y: 0, lives, stays: true });

  it('no caduca, y lo que cae a su lado, sí', () => {
    const w = playing();
    w.pickups = [left(900, 100)];
    drop(w, Crop.Corn, 2);
    expect(heaps(w)).toEqual([
      [Crop.Corn, 1],
      [Crop.Corn, 2],
    ]);
    run(w, PICKUP.life + 5);
    expect(w.pickups).toEqual([left(900, 100)]);
  });

  it('viaja como lo que se queda sin ocupar un byte más', () => {
    const w = playing();
    w.pickups = [left(900, 100)];
    const bytes = encodeSnapshot(w);
    expect(decodeSnapshot(bytes).pickups.get(900)).toMatchObject({ units: 1, going: 0, stays: true });
    // Two that fell on the same spot, with the life they had: it does not count.
    w.pickups = [left(900, 100, [1, 1])];
    expect(decodeSnapshot(encodeSnapshot(w)).pickups.get(900)).toMatchObject({ units: 2, going: 0, stays: true });
    w.pickups[0].stays = false;
    const usual = encodeSnapshot(w);
    expect(usual).toHaveLength(bytes.length);
    expect(decodeSnapshot(usual).pickups.get(900)).toMatchObject({ units: 2, going: 2, stays: false });
  });

  it('con el almacén lleno espera, y se recoge en cuanto hay sitio', () => {
    const w = playing();
    w.pickups = [left(900, 100)];
    w.stock = storeOf(w.shell().barn, 0, 0);
    goTo(w, w.pickups[0]);
    run(w, PICKUP.life + 5);
    expect(w.pickups).toHaveLength(1);
    w.stock[Crop.Corn]--;
    w.step();
    expect([w.stock[Crop.Corn], w.pickups]).toEqual([w.shell().barn, []]);
  });
});

describe('lo que cae al suelo', () => {
  it('no se junta con lo que alguien acaba de llevarse, que sigue en la lista hasta que acaba el tick', () => {
    const w = playing();
    w.pickups = [{ id: 900, crop: Crop.Corn, x: 87, y: 0, lives: [], stays: false }];
    drop(w, Crop.Corn, 1);
    expect(heaps(w)).toEqual([
      [Crop.Corn, 0],
      [Crop.Corn, 1],
    ]);
  });

  it('se junta con lo de su cultivo que tenga cerca, y con nada más', () => {
    const w = playing();
    drop(w, Crop.Corn, 5);
    drop(w, Crop.Chili, 2);
    const [{ x, y, id }] = w.pickups;
    drop(w, Crop.Corn, 3);
    expect(heaps(w)).toEqual([
      [Crop.Corn, 8],
      [Crop.Chili, 2],
    ]);
    // The heap does not move when something falls on it.
    expect(w.pickups[0]).toMatchObject({ x, y, id });
    drop(w, Crop.Corn, 1, 200);
    expect(heaps(w)).toHaveLength(3);
  });

  it('se va al montón más cercano de los que tiene al alcance', () => {
    const w = playing();
    const heap = (id: number, x: number) => ({ id, crop: Crop.Corn, x, y: 0, lives: [PICKUP.life], stays: false });
    w.pickups = [heap(900, 100 - PICKUP.heap / 2), heap(901, 100 + PICKUP.heap / 4)];
    // It falls 13 to the left.
    drop(w, Crop.Corn, 1, 113);
    expect(w.pickups.map(({ lives }) => lives.length)).toEqual([1, 2]);
  });

  it('lo que cae a la distancia justa ya hace otro montón', () => {
    const w = playing();
    drop(w, Crop.Corn, 1);
    drop(w, Crop.Corn, 1, 100 + PICKUP.heap - 1);
    expect(heaps(w)).toEqual([[Crop.Corn, 2]]);
    drop(w, Crop.Corn, 1, 100 + PICKUP.heap);
    expect(heaps(w)).toHaveLength(2);
  });

  it('cada unidad dura lo suyo: caer sobre otras ni las alarga ni la acorta', () => {
    const w = playing();
    drop(w, Crop.Corn, 2);
    run(w, 300);
    drop(w, Crop.Corn, 3);
    run(w, PICKUP.life - 301);
    expect(heaps(w)).toEqual([[Crop.Corn, 5]]);
    run(w, 1);
    expect(heaps(w)).toEqual([[Crop.Corn, 3]]);
    run(w, 299);
    expect(heaps(w)).toEqual([[Crop.Corn, 3]]);
    run(w, 1);
    expect(w.pickups).toEqual([]);
  });

  it('de un montón se coge lo que quepa, empezando por lo que antes se iba a perder, y el resto se queda', () => {
    const w = playing();
    drop(w, Crop.Corn, 2);
    run(w, 100);
    drop(w, Crop.Corn, 3);
    w.stock[Crop.Chili] = BARN - 3;
    w.events = [];
    goTo(w, w.pickups[0]);
    run(w, 1);
    expect(w.stock[Crop.Corn]).toBe(3);
    expect(w.pickups[0].lives).toEqual([PICKUP.life - 1, PICKUP.life - 1]);
    expect(w.events.filter(({ type }) => type === Ev.Pickup)).toHaveLength(1);
    run(w, 30);
    expect(heaps(w)).toEqual([[Crop.Corn, 2]]);
    w.stock[Crop.Chili] = 0;
    run(w, 1);
    expect([w.stock[Crop.Corn], w.pickups]).toEqual([5, []]);
  });

  it('lo que cae mientras alguien recoge un montón entero no se va con él', () => {
    const w = playing();
    drop(w, Crop.Corn, 2);
    const emit = w.emit.bind(w);
    w.emit = (type, x, y, ...rest) => {
      emit(type, x, y, ...rest);
      if (type === Ev.Pickup) w.dropPickup(Crop.Corn, x, y);
    };
    goTo(w, w.pickups[0]);
    run(w, 1);
    expect(w.stock[Crop.Corn]).toBe(2);
    expect(heaps(w)).toEqual([[Crop.Corn, 1]]);
  });

  it('con el suelo lleno no se pierde nada: va al montón más cercano de lo suyo, por lejos que esté', () => {
    const w = playing();
    const heap = (_: unknown, i: number) => ({
      id: i + 1,
      crop: Crop.Corn,
      x: i,
      y: 0,
      lives: [PICKUP.life],
      stays: false,
    });
    w.pickups = Array.from({ length: PICKUP.most }, heap);
    drop(w, Crop.Corn, 4, 200);
    expect(w.pickups).toHaveLength(PICKUP.most);
    expect(w.pickups.at(-1)!.lives).toHaveLength(5);
    // The first one of its crop has nowhere to go.
    drop(w, Crop.Pumpkin, 1, 200);
    drop(w, Crop.Pumpkin, 1, -200);
    expect(w.pickups).toHaveLength(PICKUP.most + 1);
    expect(heaps(w).at(-1)).toEqual([Crop.Pumpkin, 2]);
  });

  it('quien entra o vuelve ve los montones como los demás, con lo que está a punto de irse', () => {
    const w = playing(2);
    drop(w, Crop.Corn, 2);
    drop(w, Crop.Chili, 40, 0, 100);
    run(w, PICKUP.life - PICKUP.last);
    drop(w, Crop.Corn, 1);
    // A snapshot is whole: whoever has just come reads the same one.
    const seen = (): number[][] =>
      [...decodeSnapshot(encodeSnapshot(w)).pickups.values()].map(({ crop, units, going }) => [crop, units, going]);
    expect(seen()).toEqual([
      [Crop.Corn, 3, 0],
      [Crop.Chili, 31, 0],
    ]);
    run(w, 1);
    expect(seen()).toEqual([
      [Crop.Corn, 3, 2],
      [Crop.Chili, 31, 31],
    ]);
  });
});

it('montones tiene uno de cada tamaño y cultivo, parte se va antes, y una planta que cae al lado de otro', () => {
  const w = buildWorld(SCENARIOS.montones);
  const sizes = w.pickups.map(({ lives }) => lives.length);
  expect(sizes.toSorted((a, b) => a - b)).toEqual([1, 2, 3, 5, 8, 24].flatMap((units) => [units, units, units]));
  const sooner = w.pickups.map(({ lives }) => lives.filter((life) => life < PICKUP.life).length);
  expect(sooner).toEqual(sizes.map((units) => Math.ceil(units / 3)));
  expect(w.plots[8]).toMatchObject({ stage: Stage.Ripe, crop: Crop.Corn });
  const chilies = (): number[] => w.pickups.filter(({ crop }) => crop === Crop.Chili).map(({ lives }) => lives.length);
  const before = chilies();
  w.killEnemy(w.enemies[0]);
  expect(chilies().filter((units, i) => units > (before[i] ?? units)).length).toBeGreaterThan(0);
});
