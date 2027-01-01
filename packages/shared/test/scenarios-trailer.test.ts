import { expect, it } from 'vitest';
import { CHILI_CONE, CROPS, Crop, Stage, sec } from '../src/index.ts';
import { BOMB } from '../src/content/crops/pumpkin.ts';
import { hypot } from '../src/hypot.ts';
import { SCENARIOS, buildWorld } from '../src/scenarios.ts';

it('dos-grupos: las llamas alcanzan a uno en medio segundo y el otro queda para la bomba', () => {
  const w = buildWorld(SCENARIOS['dos-grupos']);
  for (let i = 0; i < sec(0.5); i++) w.step();
  const { x, y } = w.players.get(0)!.mover;
  const far = w.enemies.map((e) => hypot(e.x - x, e.y - y)).toSorted((a, b) => a - b);
  expect(far.filter((d) => d < CHILI_CONE.range)).toHaveLength(4);
  expect(far[4]).toBeGreaterThan(CHILI_CONE.range + 40);
  expect(far.at(-1)).toBeLessThan(BOMB.range + BOMB.radius);
  expect([w.night, w.stock[Crop.Chili] > 0, w.stock[Crop.Pumpkin] > 0]).toEqual([true, true, true]);
});

it('ultimo-momento y demasiado-tarde: es la misma mata, a dos segundos de despertar', () => {
  const [day, night] = [buildWorld(SCENARIOS['ultimo-momento']), buildWorld(SCENARIOS['demasiado-tarde'])];
  expect([day.night, night.night]).toEqual([false, true]);
  expect(night.plots).toEqual(day.plots);
  const plant = day.plots[7];
  expect(plant.stage).toBe(Stage.Restless);
  expect(CROPS[plant.crop].restless - plant.t).toBe(sec(2));
  for (const w of [day, night]) {
    for (let i = 0; i < sec(1.9); i++) w.step();
    expect(w.enemies.filter(({ x, y }) => hypot(x - -95, y - 85) < 60)).toEqual([]);
    for (let i = 0; i < sec(0.2); i++) w.step();
    expect(w.plots[7].stage).toBe(Stage.Empty);
  }
});
