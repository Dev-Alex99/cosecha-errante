import { expect, it } from 'vitest';
import { opennessAt } from '../src/render/eye.ts';

it('la bestia entreabre el ojo en cuanto todo se apaga, parpadea una vez y lo abre entero', () => {
  // The screen takes 0.7 s to get dark.
  expect([0, 0.45].map(opennessAt)).toEqual([0, 0]);
  expect(opennessAt(0.7)).toBeGreaterThan(0.3);
  const seen = Array.from({ length: 141 }, (_, i) => opennessAt(i / 100));
  const blinks = seen.filter((open, i) => i > 60 && open === 0 && seen[i - 1] > 0);
  expect(blinks).toHaveLength(1);
  expect(Math.max(...seen.slice(0, 104))).toBeLessThan(0.6);
  expect(seen.at(-1)).toBe(1);
});
