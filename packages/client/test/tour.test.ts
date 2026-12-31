import { Biome, TICK_RATE, decodeSnapshot } from '@ce/shared';
import { expect, it } from 'vitest';
import { LocalLink } from '../src/solo.ts';
import { tourOf } from '../src/tour.ts';

/** The biomes that whoever plays alone is told, and the second in which they are. */
function told(query: string, seconds: number): [number, number][] {
  const link = new LocalLink();
  link.guide = tourOf(query);
  const all: [number, number][] = [];
  let began = Infinity,
    biome = -1;
  link.onSnapshot = (data) => (began = Math.min(began, decodeSnapshot(data).tick));
  link.onMessage = (m) => {
    if (m.t !== 'run' || m.run.biome === biome) return;
    biome = m.run.biome;
    all.push([biome, Math.round(link['host'].world.tick / TICK_RATE)]);
  };
  link.open('Ana');
  link.send({ t: 'start' });
  for (let i = 0; i < seconds * TICK_RATE; i++) link.update(1 / TICK_RATE);
  return all;
}

it('la dirección dice por qué biomas se pasa y cada cuánto, y luego vuelve a empezar', () => {
  expect(told('?bioma=hielo,volcan&cada=3', 7)).toEqual([
    [Biome.Ice, 0],
    [Biome.Volcano, 3],
    [Biome.Ice, 6],
  ]);
});

it('con uno solo, siempre ese; sin decirlo o con nombres que no hay, la travesía de siempre', () => {
  expect(told('?bioma=volcan', 2).map(([biome]) => biome)).toEqual([Biome.Volcano]);
  for (const query of ['', '?bioma=', '?bioma=playa&cada=2']) expect(tourOf(query)).toBeNull();
});
