import { beforeEach, expect, it } from 'vitest';
import {
  Crop,
  Leg,
  PLOTS,
  Phase,
  Stage,
  TICK_RATE,
  WAY,
  World,
  decodeSnapshot,
  encodeSnapshot,
  type Snapshot,
} from '@ce/shared';
import { Leaving } from '../src/leaving.ts';
import type { Fx } from '../src/render/fx.ts';

const HOME = WAY.from.x - 20,
  OUT = WAY.from.x + 20;
let leaving: Leaving;
beforeEach(() => {
  leaving = new Leaving();
});

/** At the village, with each player there. `stages`: of the first plots. */
function see(places: number[], stages: number[], change: (w: World) => void = () => {}): Snapshot {
  const w = new World(1);
  places.forEach((_, id) => w.addPlayer(id));
  w.start();
  w.enemies = [];
  w.leg = Leg.Village;
  places.forEach((x, id) => Object.assign(w.players.get(id)!.mover, { x, y: WAY.from.y }));
  stages.forEach((stage, i) => Object.assign(w.plots[i], { stage, crop: Crop.Chili }));
  change(w);
  return decodeSnapshot(encodeSnapshot(w));
}
const RIPE: number[] = [Stage.Ripe, Stage.Growing, Stage.Restless, Stage.Ripe];
/** What is said to the first one when all go from some places to others. */
const says = (from: number[], to: number[], stages = RIPE, change?: (w: World) => void): string[] =>
  leaving.from(see(from, stages, change), see(to, stages, change), 0).flatMap(({ news }) => (news ? [news[0]] : []));

it('a quien se va dejando plantas maduras se le dice cuántas, y ellas llaman: suena una sola', () => {
  const all = leaving.from(see([HOME], RIPE), see([OUT], RIPE), 0);
  expect(all[0].news).toEqual(['La bestia vela las 3 plantas maduras: al volver, habrá que darse prisa', 4]);
  const calls = all.slice(1);
  expect(calls.map(({ x, y, a }) => [x, y, a])).toEqual([0, 2, 3].map((i) => [PLOTS[i].x, PLOTS[i].y, Crop.Chili]));
  expect(calls.map(({ act }) => act.sound)).toEqual(['ripe', 'silent', 'silent']);
});

it('al volver el primero, se desperezan una tras otra desde la puerta, sin una palabra y con un solo sonido', () => {
  const back = leaving.from(see([OUT, OUT], RIPE), see([OUT, HOME], RIPE), 0);
  expect(back.map(({ x, y }) => `${x} ${y}`).toSorted()).toEqual(
    [0, 2, 3].map((i) => `${PLOTS[i].x} ${PLOTS[i].y}`).toSorted(),
  );
  const far = back.map(({ x, y }) => Math.hypot(x - WAY.from.x, y - WAY.from.y));
  expect(far).toEqual(far.toSorted((a, b) => a - b));
  const after = back.map(({ act }) => act.after!);
  expect(after).toEqual(after.toSorted((a, b) => a - b));
  expect(after[2]).toBeGreaterThan(after[0]);
  // The last one, before whoever is back gets to the first bed.
  expect(after[2]).toBeLessThan(2 * TICK_RATE);
  expect(back.map(({ act, news }) => [act.sound, news])).toEqual([
    ['ripe', undefined],
    ['silent', undefined],
    ['silent', undefined],
  ]);
  // With somebody already there, nothing was asleep.
  expect(leaving.from(see([OUT, HOME], RIPE), see([HOME, HOME], RIPE), 0)).toEqual([]);
});

it('una sola se dice en singular, y sin ninguna no se dice nada', () => {
  expect(says([HOME], [OUT], [Stage.Growing])).toEqual([]);
  // That did not use it up.
  expect(says([HOME], [OUT], [Stage.Restless])).toEqual([
    'La bestia vela la planta madura: al volver, habrá que darse prisa',
  ]);
});

it('se dice una vez en cada visita', () => {
  expect(says([HOME], [OUT])).toHaveLength(1);
  expect(says([HOME], [OUT])).toEqual([]);
  leaving.from(
    see([HOME], RIPE),
    see([HOME], RIPE, (w) => (w.leg = Leg.Road)),
    0,
  );
  expect(says([HOME], [OUT])).toHaveLength(1);
});

it('solo al salir: ni al volver, ni ya en camino, ni por casa', () => {
  for (const [from, to] of [
    [OUT, HOME],
    [OUT, OUT + 5],
    [HOME - 5, HOME],
  ])
    expect(says([from], [to])).toEqual([]);
  // Nor does anything stretch that was not asleep.
  expect(leaving.from(see([HOME - 5], RIPE), see([HOME], RIPE), 0)).toEqual([]);
});

it('si se queda alguien que pueda cosecharlas, no; si está caído o se ha ido, sí', () => {
  expect(says([HOME, HOME], [OUT, HOME])).toEqual([]);
  // And not to whoever was already there, but to the last one who leaves.
  expect(says([OUT, HOME], [OUT + 5, OUT])).toEqual([]);
  for (const cannot of ['absent', 'downed'] as const) {
    leaving = new Leaving();
    expect(says([HOME, HOME], [OUT, HOME], RIPE, (w) => (w.players.get(1)![cannot] = true))).toHaveLength(1);
  }
  leaving = new Leaving();
  // Whoever lies on the shell is not the one who leaves.
  expect(says([HOME, HOME], [HOME, OUT], RIPE, (w) => (w.players.get(0)!.downed = true))).toEqual([]);
  expect(says([HOME, OUT], [OUT, OUT])).toHaveLength(1);
  leaving = new Leaving();
  // Nor whoever comes back to their body when it was already out there, with everything asleep.
  const alone = see([HOME, OUT], RIPE, (w) => (w.players.get(0)!.absent = true));
  expect(leaving.from(alone, see([OUT, OUT], RIPE), 0)).toEqual([]);
});

it('fuera del pueblo no se dice nunca, ni cuando ya se ha acabado', () => {
  expect(says([HOME], [OUT], RIPE, (w) => (w.leg = Leg.Road))).toEqual([]);
  expect(says([HOME], [OUT], RIPE, (w) => (w.phase = Phase.Lost))).toEqual([]);
  // Nor does anything stretch because the beast sets off.
  const gone = see([OUT], RIPE, (w) => (w.leg = Leg.Road));
  expect(leaving.from(see([OUT], RIPE), gone, 0)).toEqual([]);
});

it('el polen va de cada planta hacia la puerta, y al desperezarse sueltan hojas donde están', () => {
  const thrown: { x: number; vx: number }[] = [];
  const fx = {
    add: (_: string, x: number, _y: number, { vx = 0 }) => void thrown.push({ x, vx }),
    puff: (x: number) => void thrown.push({ x, vx: 0 }),
    flash() {},
  } as unknown as Fx;
  const show = (from: number, to: number) => {
    thrown.length = 0;
    const { act, x, y, a } = leaving.from(see([from], RIPE), see([to], RIPE), 0).find((one) => one.act.show)!;
    act.show!(fx, x, y, a);
    return x;
  };
  const left = show(HOME, OUT);
  expect(thrown.some(({ x, vx }) => x > left + 60 && x < WAY.from.x + 5 && vx > 0)).toBe(true);
  const back = show(OUT, HOME);
  expect(thrown.length).toBeGreaterThan(0);
  expect(thrown.every(({ x }) => x === back)).toBe(true);
});
