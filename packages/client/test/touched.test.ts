import { expect, it } from 'vitest';
import { EnemyKind, Shot, type EnemyView, type ShotKind, type Snapshot } from '@ce/shared';
import type { Ghost } from '../src/render/moment.ts';
import { flown, touched } from '../src/touched.ts';
import './all-cards.ts';

it('un disparo de este jugador se para en la Reina por alto que le dé, y no si sale de detrás de ella', () => {
  const queen = { id: 4, kind: EnemyKind.NestQueen, x: 0, y: 0, hp: 9, state: 'walk' } as EnemyView;
  const now = { enemies: new Map([[4, queen]]) } as Partial<Snapshot> as Snapshot;
  const at = (x: number, vx: number): EnemyView | undefined =>
    touched({ kind: Shot.Pebble, x, y: -60, vx, struck: -1 } as Ghost, now);
  expect([at(-12, 300), at(12, -300)]).toEqual([queen, queen]);
  expect([at(12, 300), at(-12, -300)]).toEqual([undefined, undefined]);
});

it('lo que vuela por encima de todos hasta caer no se para en nadie, y lo demás sí', () => {
  const tick = { id: 4, kind: EnemyKind.Tick, x: 0, y: 0, hp: 9, state: 'walk' } as EnemyView;
  const now = { enemies: new Map([[4, tick]]) } as Partial<Snapshot> as Snapshot;
  const over = (kind: ShotKind): number =>
    flown([{ kind, x: 0, y: 0, vx: 30, vy: 0, life: 9, pace: 1, struck: 0, hits: 1 } as Ghost], now).length;
  expect([Shot.Bomb, Shot.Onion, Shot.Pebble].map(over)).toEqual([1, 1, 0]);
});
