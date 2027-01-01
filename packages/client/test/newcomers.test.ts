import { expect, it } from 'vitest';
import type { PlayerView } from '@ce/shared';
import { CLIMBS } from '../src/entities/player.ts';
import { Newcomers } from '../src/render/newcomers.ts';

const those = (...ids: number[]): PlayerView[] => ids.map((id) => ({ id }) as PlayerView);

it('quien entra en la sala llega andando hasta su sitio, y quien ya estaba no se mueve', () => {
  const room = new Newcomers();
  room.look(those(0, 1), 1, 10);
  expect(room.left(0, 20, 10)).toBe(0);
  expect(room.left(1, 20, 10)).toBe(CLIMBS - 20);
  room.look(those(0, 1), 1, 11);
  const half = room.left(1, 20, 11);
  expect(half).toBeGreaterThan(0);
  expect(half).toBeLessThan(CLIMBS - 20);
  room.look(those(0, 1, 2), 1, 13);
  expect([room.left(1, 20, 13), room.left(2, -20, 13)]).toEqual([0, CLIMBS + 20]);
});

it('quien se va y vuelve a entrar en ese sitio llega otra vez', () => {
  const room = new Newcomers();
  room.look(those(0, 1), 0, 0);
  room.look(those(0, 1), 0, 5);
  room.look(those(0), 0, 6);
  room.look(those(0, 1), 0, 7);
  expect(room.left(1, 0, 7)).toBe(CLIMBS);
  expect(room.left(0, 0, 7)).toBe(0);
});

it('quien ya estaba en el caparazón antes de abrirse la sala no vuelve a subir, aunque seas tú', () => {
  const room = new Newcomers();
  room.isHere(0);
  room.look(those(0, 1), 0, 10);
  expect(room.left(0, 20, 10)).toBe(0);
  room.look(those(0, 1, 2), 0, 11);
  expect(room.left(2, 20, 11)).toBe(CLIMBS - 20);
});
