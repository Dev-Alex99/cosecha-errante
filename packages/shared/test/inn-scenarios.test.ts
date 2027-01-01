import { expect, it } from 'vitest';
import {
  BUILDINGS,
  Btn,
  Building,
  Deed,
  Ev,
  Guest,
  MOUTH,
  SONG,
  Stage,
  isHosted,
  nearestPlot,
  sec,
  type World,
} from '../src/index.ts';
import { SCENARIOS, buildWorld } from '../src/scenarios.ts';

const run = (w: World, ticks: number): void => {
  for (let i = 0; i < ticks; i++) w.step();
};
const press = (w: World): void =>
  w.applyInput(0, { seq: 1, mx: 0, my: 0, ax: 0, ay: 0, buttons: Btn.Interact, crop: 0 });

it.each(['canto', 'canto-4'] as const)('en %s, lo que oye la canción no despierta, y lo demás sí', (name) => {
  const w = buildWorld(SCENARIOS[name]);
  run(w, SONG.after + sec(4.5));
  expect(w.players.get(0)!.deed).toBe(Deed.Sing);
  expect(w.plots.slice(0, 3).map(({ stage }) => stage)).toEqual([Stage.Restless, Stage.Restless, Stage.Restless]);
  expect(w.plots.some(({ stage }) => stage === Stage.Empty)).toBe(true);
});

it.each(['arriero', 'arriero-noche'] as const)('en %s se da de comer desde lejos, a la primera', (name) => {
  const w = buildWorld(SCENARIOS[name]),
    { x, y } = w.players.get(0)!.mover;
  expect(Math.hypot(x - MOUTH.x, y - MOUTH.y)).toBeGreaterThan(MOUTH.r * 3);
  expect(nearestPlot(w.plots, x, y)).toBe(-1);
  press(w);
  expect(w.events.map(({ type }) => type)).toContain(Ev.Toss);
});

it('en posada, lo último que falta la acaba', () => {
  const w = buildWorld(SCENARIOS.posada);
  expect(isHosted(Guest.Singer, w.village)).toBe(false);
  press(w);
  expect(w.village.works[Building.Inn]!.level).toBe(BUILDINGS[Building.Inn].levels.length);
  expect(isHosted(Guest.Singer, w.village)).toBe(true);
});
