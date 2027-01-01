import { expect, it } from 'vitest';
import { AWAKENED, Awakened, Boss, EnemyKind, Guest, computeStats, type EnemyView, type Snapshot } from '@ce/shared';
import { herderOf } from '../src/entities/herder.ts';
import { victimOf } from '../src/entities/victim.ts';
import './all-cards.ts';

const HERDS = computeStats([], Guest.Goatherd).leash,
  USUAL = AWAKENED.leash;
/** Who a corn that warns in the middle goes for, if they are that far from it. */
function goesFor(
  leashes: number[],
  far: number[],
  kind: EnemyKind = Awakened.Corn,
  { down = -1, away = -1, boss, state = 'walk' }: { down?: number; away?: number; boss?: number; state?: string } = {},
): number | undefined {
  const players = far.map((x, id) => ({ id, x, y: 0, downed: id === down, absent: id === away }));
  const e = { kind, x: 0, y: 0 } as EnemyView;
  const enemies = new Map(boss === undefined ? [] : [[1, { kind: Boss.NestQueen, x: boss, y: 0, state }]]);
  const now = { players, shots: new Map(), enemies } as unknown as Snapshot;
  return victimOf(e, 'warn', now, (plant, seen) => herderOf(plant, seen, leashes))?.id;
}

it('lo que despierta avisa a quien lo pastorea, aunque haya alguien más cerca', () => {
  expect(goesFor([USUAL, USUAL], [30, 60])).toBe(0);
  expect(goesFor([USUAL, HERDS], [30, 60])).toBe(1);
  // The rest go for whoever is closest, as always.
  expect(goesFor([USUAL, HERDS], [10, 16], EnemyKind.Tick)).toBe(0);
});

it('de dos que lo pastorean, al más cercano; y si ha caído, al otro', () => {
  expect(goesFor([HERDS, USUAL, HERDS], [70, 20, 50])).toBe(2);
  expect(goesFor([HERDS, USUAL, HERDS], [70, 20, 50], Awakened.Corn, { down: 2 })).toBe(0);
  expect(goesFor([HERDS, USUAL, HERDS], [70, 20, 50], Awakened.Corn, { away: 2 })).toBe(0);
  expect(goesFor([HERDS, HERDS, HERDS], [70, 50, 60])).toBe(1);
});

it('a quien no lo oye desde allí no le quita el aviso a nadie', () => {
  expect(goesFor([USUAL, HERDS], [30, HERDS + 1])).toBe(0);
});

it('si aún no llega hasta quien lo pastorea, no avisa a nadie', () => {
  expect(goesFor([USUAL, HERDS], [30, HERDS - 1], Awakened.Onion)).toBeUndefined();
});

it('con un jefe al lado no va a por quien lo pastorea; con uno lejos, sí', () => {
  const near = AWAKENED.hunts - 1;
  expect(goesFor([USUAL, HERDS], [30, 60], Awakened.Corn, { boss: near })).toBe(0);
  expect(goesFor([USUAL, HERDS], [30, 60], Awakened.Corn, { boss: near + 2 })).toBe(1);
  // And neither for one that nothing touches now, which the server leaves alone.
  expect(goesFor([USUAL, HERDS], [30, 60], Awakened.Corn, { boss: near, state: 'climb' })).toBe(1);
});
