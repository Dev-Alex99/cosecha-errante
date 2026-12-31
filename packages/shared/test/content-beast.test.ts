import { describe, expect, it } from 'vitest';
import {
  BEAST,
  Btn,
  CROPS,
  Crop,
  MOUTH,
  Stage,
  World,
  decodeSnapshot,
  encodeSnapshot,
  hunger,
  sec,
  type CropKind,
} from '../src/index.ts';

const corn = CROPS[Crop.Corn];

function playing(food: number = BEAST.foodStart): World {
  const w = new World(7);
  w.addPlayer(0);
  w.start();
  // The nests have their own tests.
  w.enemies = [];
  w.food = food;
  w.step();
  return w;
}
function give(w: World, crop: CropKind): void {
  const p = w.players.get(0)!;
  Object.assign(p.mover, { x: MOUTH.x, y: MOUTH.y });
  p.interactCd = 0;
  w.stock[crop]++;
  w.applyInput(0, { seq: 1, mx: 0, my: 0, ax: 0, ay: 0, buttons: Btn.Interact, crop });
}
/** How many ticks it takes to do that. */
function until(w: World, done: () => boolean): number {
  let ticks = 0;
  for (; !done(); ticks++) {
    if (ticks > sec(120)) throw new Error('never');
    w.step();
  }
  return ticks;
}

describe('una bestia contenta', () => {
  it('empieza contenta, y sin darle de comer deja de estarlo', () => {
    const w = playing();
    expect(w.content).toBe(true);
    until(w, () => !w.content);
    expect(w.food).toBeLessThan(BEAST.contentUntil);
    expect(w.food).toBeGreaterThan(BEAST.contentUntil - 0.1);
  });

  it('se pone contenta al pasar de la mitad de la comida, y no antes', () => {
    const w = playing(BEAST.content - corn.food - 1);
    expect(w.content).toBe(false);
    give(w, Crop.Corn);
    w.step();
    expect(w.food).toBeLessThan(BEAST.content);
    expect(w.content).toBe(false);
    give(w, Crop.Corn);
    w.step();
    expect(w.content).toBe(true);
  });

  it('rozar el umbral no la hace cambiar', () => {
    const w = playing(BEAST.content + 0.05);
    let changes = 0;
    for (let i = 0, was = w.content; i < sec(60); i++) {
      // Around the threshold, on one side and on the other.
      if (w.food < BEAST.content - 1) w.food = BEAST.content + 0.05;
      w.step();
      if (w.content !== was) changes++;
      was = w.content;
    }
    expect([w.content, changes]).toEqual([true, 0]);
    // Nor from below: almost there is not there.
    const sad = playing(BEAST.contentUntil - 1);
    for (let i = 0; i < sec(60); i++) {
      if (sad.food < BEAST.contentUntil - 1) sad.food = BEAST.content;
      sad.step();
      expect(sad.content).toBe(false);
    }
  });

  it('aunque el equipo entero tenga hambre, un cultivo la deja contenta un rato', () => {
    const w = playing(BEAST.contentUntil - 1);
    for (let id = 1; id < 4; id++) w.addPlayer(id);
    const least = Math.min(...CROPS.map(({ food }) => food));
    w.food = BEAST.content - least + 0.5;
    give(w, CROPS.findIndex(({ food }) => food === least) as CropKind);
    w.step();
    expect(w.content).toBe(true);
    expect(until(w, () => !w.content)).toBeGreaterThan(sec((BEAST.content - BEAST.contentUntil) / hunger(4)) - 1);
  });

  it('llega al cliente', () => {
    for (const food of [90, 20]) {
      const w = playing(food);
      for (const night of [false, true]) {
        const s = decodeSnapshot(encodeSnapshot(Object.assign(w, { night })));
        expect([s.content, s.night, s.phase]).toEqual([food > 50, night, w.phase]);
      }
    }
  });
});

describe('las plantas de una bestia contenta', () => {
  const growing = (food: number, t = 0): World => {
    const w = playing(food);
    w.plots[0] = { stage: Stage.Growing, crop: Crop.Corn, t, patience: 1, compost: false, wild: false, frozen: false };
    return w;
  };
  /** Keeps its food where it was. */
  const grow = (w: World, ticks: number): void => {
    const { food } = w;
    for (let i = 0; i < ticks; i++) {
      w.step();
      w.food = food;
    }
  };

  it('crecen antes, y las demás, a su paso', () => {
    const ripens = (food: number): number => {
      const w = growing(food);
      return until(w, () => {
        w.food = food;
        return w.plots[0].stage === Stage.Ripe;
      });
    };
    expect(ripens(BEAST.contentUntil - 5)).toBe(corn.grow);
    const helped = ripens(BEAST.content + 5);
    expect(helped).toBeLessThan(corn.grow);
    expect(helped).toBe(Math.ceil(corn.grow / BEAST.contentGrowth));
  });

  it('al cambiar, cada una sigue desde donde iba', () => {
    const w = growing(BEAST.content + 5);
    grow(w, 100);
    const { t } = w.plots[0];
    expect(t).toBeCloseTo(100 * BEAST.contentGrowth);
    w.food = BEAST.contentUntil - 5;
    w.step();
    // That tick it grew before the beast noticed.
    expect(w.plots[0]).toEqual({
      stage: Stage.Growing,
      crop: Crop.Corn,
      t: t + BEAST.contentGrowth,
      patience: 1,
      compost: false,
      wild: false,
      frozen: false,
    });
    w.step();
    expect(w.plots[0].t).toBeCloseTo(t + BEAST.contentGrowth + 1);
    w.food = BEAST.content + 5;
    w.step();
    w.step();
    expect(w.plots[0].t).toBeCloseTo(t + 2 * BEAST.contentGrowth + 2);
    expect(w.plots[0].stage).toBe(Stage.Growing);
  });

  it('una vez maduras no se pasan antes: es una ayuda', () => {
    for (const food of [BEAST.content + 5, BEAST.contentUntil - 5]) {
      const w = playing(food);
      w.plots[0] = {
        stage: Stage.Ripe,
        crop: Crop.Corn,
        t: 0,
        patience: 1,
        compost: false,
        wild: false,
        frozen: false,
      };
      grow(w, corn.ripe - 1);
      expect(w.plots[0].stage).toBe(Stage.Ripe);
      grow(w, corn.restless);
      expect(w.plots[0].stage).toBe(Stage.Restless);
      grow(w, 1);
      expect(w.plots[0].stage).toBe(Stage.Empty);
    }
  });
});
