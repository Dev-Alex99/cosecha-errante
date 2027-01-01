import { expect, it } from 'vitest';
import {
  BEAST,
  Btn,
  Building,
  CROPS,
  Crop,
  Deed,
  EnemyKind,
  Ev,
  Guest,
  MOUTH,
  SONG,
  Stage,
  computeStats,
  foodOf,
  hatsOf,
  isHosted,
  nearestPlot,
  sec,
  type CropKind,
  type World,
} from '../src/index.ts';
import { SCENARIOS, buildWorld } from '../src/scenarios.ts';

const CARRIES = computeStats([], Guest.Muleteer);
const run = (w: World, ticks: number): void => {
  for (let i = 0; i < ticks; i++) w.step();
};
const press = (w: World, crop: CropKind = Crop.Corn): void =>
  w.applyInput(0, { seq: 1, mx: 0, my: 0, ax: 0, ay: 0, buttons: Btn.Interact, crop });

it.each(['canto', 'canto-4'] as const)('en %s, lo que oye la canción no despierta, y lo demás sí', (name) => {
  const w = buildWorld(SCENARIOS[name]);
  run(w, SONG.after + sec(4.5));
  expect(w.players.get(0)!.deed).toBe(Deed.Sing);
  expect(w.plots.slice(0, 3).map(({ stage }) => stage)).toEqual([Stage.Restless, Stage.Restless, Stage.Restless]);
  expect(w.plots.some(({ stage }) => stage === Stage.Empty)).toBe(true);
});

it.each(['arriero', 'arriero-noche', 'arriero-harta'] as const)(
  'en %s se da de comer desde lejos, a la primera',
  (name) => {
    const w = buildWorld(SCENARIOS[name]),
      { x, y } = w.players.get(0)!.mover;
    expect(Math.hypot(x - MOUTH.x, y - MOUTH.y)).toBeGreaterThan(MOUTH.r * 3);
    expect(nearestPlot(w.plots, x, y)).toBe(-1);
    press(w);
    expect(w.events.map(({ type }) => type)).toContain(Ev.Toss);
  },
);

it('en arriero-harta, lo que se lanza en el acto se pierde, y un segundo después le cabe', () => {
  const w = buildWorld(SCENARIOS['arriero-harta']);
  const fits = (): boolean => BEAST.foodMax - w.food >= foodOf(Crop.Corn, CARRIES) / 2;
  run(w, 2);
  expect(fits()).toBe(false);
  press(w);
  expect(w.events.map(({ type }) => type)).toContain(Ev.Toss);
  run(w, sec(1));
  expect(fits()).toBe(true);
  expect(w.stock[Crop.Corn]).toBeGreaterThan(5);
});

it('en arriero-sazon, lo que se lanza desde lejos le hace el efecto entero', () => {
  const w = buildWorld(SCENARIOS['arriero-sazon']),
    before = w.beastHp;
  press(w, Crop.Pumpkin);
  expect(w.events.map(({ type }) => type)).toEqual(expect.arrayContaining([Ev.Toss, Ev.Spice]));
  expect(w.events.map(({ type }) => type)).not.toContain(Ev.Feast);
  expect(w.beastHp - before).toBeGreaterThan(CROPS[Crop.Pumpkin].effect!.heal! * 2);
});

it('en posada, lo último que falta la acaba', () => {
  const w = buildWorld(SCENARIOS.posada);
  expect(isHosted(Guest.Singer, w.village)).toBe(false);
  press(w);
  expect(w.village.works[Building.Inn]!.level).toBe(1);
  expect(isHosted(Guest.Singer, w.village)).toBe(true);
});

it('en sombreros, con el segundo nivel salen los dos que el grupo tenía ganados', () => {
  const w = buildWorld(SCENARIOS.sombreros);
  expect(hatsOf(w.village)).toEqual([]);
  press(w);
  expect(w.village.works[Building.Inn]!.level).toBe(2);
  expect(hatsOf(w.village)).toHaveLength(2);
});

it.each(['cabrero', 'cabrero-4'] as const)('en %s, las plantas despiertas van hacia él y no al corazón', (name) => {
  const w = buildWorld(SCENARIOS[name]),
    { x } = w.players.get(0)!.mover;
  const plants = w.enemies.filter(({ kind }) => kind !== EnemyKind.Tick);
  const before = plants.map((e) => x - e.x);
  run(w, sec(1));
  plants.forEach((e, i) => expect(x - e.x).toBeLessThan(before[i]));
});

it('en golosa, lo que come le da vida', () => {
  const w = buildWorld(SCENARIOS.golosa),
    { hp } = w.players.get(0)!,
    units = w.stock[Crop.Corn];
  press(w);
  expect(w.players.get(0)!.deed).toBe(Deed.Eat);
  expect(w.stock[Crop.Corn]).toBe(units - 1);
  expect(w.players.get(0)!.hp).toBeGreaterThan(hp);
});
