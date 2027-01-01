import { expect, it } from 'vitest';
import { BUILDINGS, Btn, Building, Crop, EnemyKind, Phase, TICK_RATE, type World } from '../src/index.ts';
import { SCENARIOS, buildWorld } from '../src/scenarios.ts';
import { worksOf } from '../src/village.ts';

/** Until it ends, with somebody who only shoots or does nothing. */
function end(w: World, buttons: number): World {
  for (let seq = 1; seq <= 12 * TICK_RATE && w.phase === Phase.Playing; seq++) {
    w.applyInput(0, { seq, mx: 0, my: 0, ax: 40, ay: -30, buttons, crop: Crop.Corn });
    w.step();
  }
  return w;
}

it('en final-4 una piedra acaba con la última Reina y con el viaje, que ya tiene qué contar', () => {
  const w = end(buildWorld(SCENARIOS['final-4']), Btn.Fire);
  expect(w.phase).toBe(Phase.Won);
  expect(w.tale().days.flatMap(({ fell }) => fell)).toContain(EnemyKind.LastQueen);
  expect(w.tale().players).toHaveLength(4);
});

it('en final-solo la bestia cae sola en la segunda tierra, con sus cinco días', () => {
  const w = end(buildWorld(SCENARIOS['final-solo']), 0);
  expect([w.phase, w.stretch]).toEqual([Phase.Lost, 1]);
  expect(w.tale().days.map(({ day }) => day)).toEqual([1, 2, 3, 4, 5]);
});

it('en llegada-al-valle se llega igual, con todo lo que se puede levantar en pie', () => {
  const w = end(buildWorld(SCENARIOS['llegada-al-valle']), Btn.Fire);
  expect(w.phase).toBe(Phase.Won);
  for (const id of Object.values(Building))
    expect([id, worksOf(w.village, id).level]).toEqual([id, BUILDINGS[id].levels.length]);
});
