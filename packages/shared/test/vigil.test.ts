import { expect, it } from 'vitest';
import { CROPS, Crop, Leg, Stage, WAY, World, decodeSnapshot, encodeSnapshot } from '../src/index.ts';
import { SCENARIOS, buildWorld } from '../src/scenarios.ts';

const OUT = WAY.from.x + 40;

/** At the village, with somebody at each place and three plants: one restless, one ripe and one that is about to be. */
function stopped(...places: number[]): World {
  const w = new World(1);
  places.forEach((_, id) => w.addPlayer(id));
  w.start();
  Object.assign(w, { leg: Leg.Village, enemies: [], food: 60 });
  places.forEach((x, id) => Object.assign(w.players.get(id)!.mover, { x, y: WAY.from.y }));
  const { grow, ripe, restless } = CROPS[Crop.Corn];
  for (const [i, stage, t] of [
    [0, Stage.Restless, restless - 3],
    [1, Stage.Ripe, ripe - 3],
    [2, Stage.Growing, grow - 3],
  ] as const)
    Object.assign(w.plots[i], { stage, t, crop: Crop.Corn });
  return w;
}
const run = (w: World, ticks: number): void => {
  for (let i = 0; i < ticks; i++) w.step();
};
const stages = (w: World): number[] => w.plots.slice(0, 3).map(({ stage }) => stage);

it('mientras no hay nadie en casa, lo maduro espera como estaba y lo demás sigue creciendo', () => {
  const w = stopped(OUT);
  run(w, 300);
  expect(stages(w)).toEqual([Stage.Restless, Stage.Ripe, Stage.Ripe]);
  expect(w.plots[2].t).toBe(0);
  expect(w.enemies).toEqual([]);
  // Whoever draws knows which ones.
  const seen = (): boolean[] => decodeSnapshot(encodeSnapshot(w)).plots.map(({ waits }) => waits);
  expect(seen().slice(0, 4)).toEqual([true, true, true, false]);

  // One step on the shell, and it is as if nothing had been.
  w.players.get(0)!.mover.x = WAY.from.x;
  expect(seen()).not.toContain(true);
  run(w, 4);
  expect(stages(w)).toEqual([Stage.Empty, Stage.Restless, Stage.Ripe]);
  expect(w.enemies).toHaveLength(1);
});

it('con alguien en casa que pueda cosechar, nada espera; quien se ha ido o está caído no cuenta', () => {
  const shared = stopped(OUT, 0);
  run(shared, 4);
  expect(shared.enemies).toHaveLength(1);
  for (const cannot of ['absent', 'downed'] as const) {
    const w = stopped(OUT, 0);
    w.players.get(1)![cannot] = true;
    run(w, 4);
    expect(w.enemies).toEqual([]);
  }
  // With nobody connected there is no one to wait for.
  const alone = stopped(OUT);
  alone.players.get(0)!.absent = true;
  run(alone, 4);
  expect(alone.enemies).toHaveLength(1);
});

it('en el camino no espera nada, tampoco cuando la bestia se levanta con alguien aún en el pueblo', () => {
  const w = stopped(OUT);
  w.leg = Leg.Road;
  run(w, 4);
  expect(w.enemies).toHaveLength(1);
});

it('en vela, un paso hacia el pueblo deja todo maduro en casa y a la bestia velándolo', () => {
  const w = buildWorld(SCENARIOS.vela);
  const waits = () => decodeSnapshot(encodeSnapshot(w)).plots.map((plot) => plot.waits);
  expect(waits()).toEqual(w.plots.map(() => false));
  expect(w.plots.every(({ stage }) => stage === Stage.Ripe)).toBe(true);
  w.players.get(0)!.mover.x += 40;
  expect(waits()).toEqual(w.plots.map(() => true));
});
