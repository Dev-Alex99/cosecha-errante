import { expect, it } from 'vitest';
import { BARN, EnemyKind, type EnemyView, type Snapshot } from '@ce/shared';
import { alarmText, spillText, storeText } from '../src/alerts.ts';

it('avisa de las plantas que nadie atiende, por su nombre o cuántas son', () => {
  const with_ = (...enemies: Partial<EnemyView>[]): Snapshot =>
    ({ enemies: new Map(enemies.map((e, i) => [i, e])) }) as unknown as Snapshot;
  const tick = { kind: EnemyKind.Tick, state: 'walk' },
    chili = { kind: EnemyKind.Chili, state: 'loose' },
    corn = { kind: EnemyKind.Corn, state: 'gnaw' };
  expect(alarmText(with_(tick, { ...chili, state: 'walk' }))).toBe('');
  expect(alarmText(with_(tick, chili))).toBe('¡Chile va al corazón! Acércate');
  expect(alarmText(with_(chili, tick, corn))).toBe('¡2 plantas van al corazón! Acércate');
});

it('dice cuánto hay en el almacén y, lleno, qué pasa con lo demás', () => {
  expect(storeText([2, 1, 0])).toBe(`Almacén 3/${BARN}`);
  expect(storeText([BARN - 1, 1, 0])).toBe('Almacén lleno · lo que no cabe cae al suelo y dura 25 s');
});

it('antes de cosechar dice lo que no cabe', () => {
  expect(spillText(3, [BARN - 3, 0, 0])).toBe('');
  expect(spillText(3, [BARN - 1, 0, 0])).toBe(' · caben 1 de 3');
  expect(spillText(3, [BARN, 0, 0])).toBe(' · al suelo: no cabe');
});
