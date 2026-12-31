import { expect, it } from 'vitest';
import type { RosterEntry } from '@ce/shared';
import { newsOfRoom } from '../src/lobby.ts';

const those = (...names: string[]): RosterEntry[] =>
  names.map((name) => ({ id: 'ABCD'.indexOf(name[0]), name, online: true }));

it('de la sala se dice quién entra y quién se va, y nada de los que siguen', () => {
  const [ana, ...rest] = those('Ana', 'Bea', 'Ciro');
  expect(newsOfRoom([ana], [ana, ...rest])).toBe('Ha entrado Bea. Ha entrado Ciro.');
  expect(newsOfRoom([ana, ...rest], those('Ana', 'Ciro'))).toBe('Se ha ido Bea.');
  expect(newsOfRoom([ana, ...rest], those('Ana', 'Ciro', 'Dora'))).toBe('Se ha ido Bea. Ha entrado Dora.');
  // Somebody else in the same seat.
  expect(newsOfRoom(those('Ana', 'Bea'), those('Ana', 'Berta'))).toBe('Se ha ido Bea. Ha entrado Berta.');
  const away = rest.map((one) => ({ ...one, online: false }));
  expect(newsOfRoom([ana, ...rest], [ana, ...away])).toBe('');
});
