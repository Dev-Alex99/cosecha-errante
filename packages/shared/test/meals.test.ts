import { describe, expect, it } from 'vitest';
import {
  atNightfall,
  BEAST,
  Btn,
  CROPS,
  Crop,
  DAY_TICKS,
  MOUTH,
  NIGHT_TICKS,
  PLOTS,
  Stage,
  World,
  decodeSnapshot,
  encodeSnapshot,
  sec,
  type CropKind,
  type PlayerInput,
} from '../src/index.ts';

const input = (o: Partial<PlayerInput> = {}): PlayerInput => ({
  seq: 1,
  mx: 0,
  my: 0,
  ax: 100,
  ay: 0,
  buttons: 0,
  crop: 0,
  ...o,
});

function playing(): World {
  const w = new World(7);
  w.addPlayer(0);
  w.start();
  // The nests have their own tests.
  w.enemies = [];
  return w;
}
function standOn(w: World, x: number, y: number): void {
  const m = w.players.get(0)!.mover;
  m.x = x;
  m.y = y;
}
function interact(w: World, crop = 0): void {
  w.players.get(0)!.interactCd = 0;
  w.applyInput(0, input({ buttons: Btn.Interact, crop }));
}
function run(w: World, ticks: number): void {
  for (let i = 0; i < ticks; i++) w.step();
}

describe('la bestia nota lo que come', () => {
  /** Neither hungry nor well fed. */
  const PLAIN = 40;
  const walked = (w: World, ticks: number): number => {
    const { distance } = w;
    run(w, ticks);
    return w.distance - distance;
  };
  const usual = (ticks: number): number => ticks / sec(1);
  const eating = (crop: CropKind, change: object = {}): World => {
    const w = playing();
    Object.assign(w, { food: PLAIN, stock: CROPS.map(() => 20), ...change });
    standOn(w, MOUTH.x, MOUTH.y);
    interact(w, crop);
    return w;
  };
  const HASTE = CROPS[Crop.Chili].effect!.haste!;
  const HEAL = CROPS[Crop.Pumpkin].effect!.heal!;

  it('con un chile corre más, y luego vuelve a su paso', () => {
    const w = eating(Crop.Chili);
    expect(walked(w, HASTE)).toBeCloseTo(usual(HASTE) * BEAST.hasteSpeed);
    expect(walked(w, 10)).toBeCloseTo(usual(10));
    expect(w.haste).toBe(0);
  });

  it('la prisa se multiplica con el paso de la bien alimentada', () => {
    const w = eating(Crop.Chili, { food: 90 });
    expect(walked(w, 30)).toBeCloseTo(BEAST.hasteSpeed * BEAST.wellFedSpeed);
  });

  it('dos chiles duran el doble, pero no corre el doble', () => {
    const w = eating(Crop.Chili);
    interact(w, Crop.Chili);
    expect(w.haste).toBe(2 * HASTE);
    expect(walked(w, 2 * HASTE)).toBeCloseTo(usual(2 * HASTE) * BEAST.hasteSpeed);
    expect(walked(w, 10)).toBeCloseTo(usual(10));
  });

  it('solo lo nota si se lo come: plantarlo no le hace nada', () => {
    const w = playing();
    w.beastHp = 100;
    for (const [i, crop] of [Crop.Chili, Crop.Pumpkin].entries()) {
      standOn(w, PLOTS[i].x, PLOTS[i].y);
      interact(w, crop);
      expect(w.plots[i].stage).not.toBe(Stage.Empty);
    }
    expect([w.haste, w.beastHp]).toEqual([0, 100]);
  });

  it('la prisa tiene un tope', () => {
    const w = eating(Crop.Chili, { food: 5 });
    for (let i = 0; i * HASTE < BEAST.hasteMax; i++) interact(w, Crop.Chili);
    expect(w.haste).toBe(BEAST.hasteMax);
  });

  it('sin comida no anda por mucha prisa que tenga', () => {
    const w = eating(Crop.Chili);
    w.food = 0;
    expect(walked(w, 10)).toBe(0);
  });

  it('la calabaza le devuelve vida, pero solo la perdida', () => {
    expect(eating(Crop.Pumpkin, { beastHp: 100 }).beastHp).toBe(100 + HEAL);
    expect(eating(Crop.Pumpkin, { beastHp: BEAST.hp - HEAL / 2 }).beastHp).toBe(BEAST.hp);
  });

  it('la prisa llega al cliente, también la última que queda', () => {
    const w = playing();
    const arrives = (haste: number): number => decodeSnapshot(encodeSnapshot(Object.assign(w, { haste }))).haste;
    expect([0, BEAST.hasteMax].map(arrives)).toEqual([0, BEAST.hasteMax]);
    expect(arrives(BEAST.hasteMax / 2)).toBeCloseTo(BEAST.hasteMax / 2, -1);
    expect(arrives(1)).toBeGreaterThan(0);
  });
});

describe('dónde estará la bestia al caer la próxima noche', () => {
  const ahead = (w: World): number => atNightfall(w.distance, w.walkSpeed(), w.night, w.clock);

  it('a su paso, llega ahí justo cuando anochece', () => {
    const w = playing();
    w.food = 40;
    w.clock = DAY_TICKS - sec(10);
    const there = ahead(w);
    while (!w.night) w.step();
    expect(w.distance).toBeCloseTo(there, 5);
  });

  it('de noche cuenta lo que queda de ella y el día entero', () => {
    const w = playing();
    w.food = 40;
    w.night = true;
    w.clock = NIGHT_TICKS - sec(5);
    expect(ahead(w) - w.distance).toBeCloseTo((sec(5) + DAY_TICKS) / sec(1), 5);
  });

  it('se adelanta con prisa o bien alimentada, y sin comida se queda donde está', () => {
    const w = playing();
    const withFood = (food: number, haste = 0): number => {
      w.food = food;
      w.haste = haste;
      return ahead(w) - w.distance;
    };
    const usual = withFood(40);
    expect(withFood(40, sec(1))).toBeCloseTo(usual * BEAST.hasteSpeed, 5);
    expect(withFood(BEAST.wellFed + 1)).toBeCloseTo(usual * BEAST.wellFedSpeed, 5);
    expect(withFood(0, sec(1))).toBe(0);
  });
});

it('parada sin comida, la prisa se gasta igual', () => {
  const w = playing();
  w.food = 0;
  w.haste = sec(4);
  const { distance } = w;
  run(w, sec(3));
  expect(w.distance).toBe(distance);
  expect(w.haste).toBe(sec(1));
});
