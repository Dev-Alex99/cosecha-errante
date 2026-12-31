import { describe, expect, it } from 'vitest';
import { Biome, Boss, type DayTale } from '@ce/shared';
import { LANDS, TREE, crownOf, fellIn, momentsOf, treeOf, unseen, type Tree } from '../src/growth/ending.ts';
import { pixelOf } from '../src/growth/end.ts';
import { landOf } from '../src/growth/apart.ts';
import * as journey from '../src/growth/journey.ts';

const day = (n: number, life = 0): DayTale => ({
  day: n,
  stretch: Math.floor((n - 1) / 3),
  harvested: 5,
  saved: 1,
  awakened: 1,
  shot: 0,
  fed: 0,
  given: 0,
  killed: 0,
  harm: life > 0 ? [{ by: 'parasites', night: true, life }] : [],
  fell: [],
  built: [],
});
const pieces = { ...journey, rebuiltOf: () => 'whole' as const };
const lands = [Biome.Forest, Biome.Ice, Biome.Volcano];
const after = (days: number, won = false, met = won): Tree => ({
  lands,
  days: Array.from({ length: days }, (_, i) => day(i + 1)),
  won,
  met,
});
/** How much is out at that moment, from 0 to 1. */
function out(tree: Tree, t: number): number {
  const growth = treeOf(tree),
    seen = new Uint32Array(growth.pixels.length);
  // `Living` goes fast at first.
  growth.show(1 - (1 - t) ** 2, seen);
  return seen.reduce((sum, pixel) => sum + Number(pixel !== 0), 0);
}

describe('el árbol del viaje', () => {
  it('abre los días en su orden, cada tierra antes que los suyos, y lo último al final', () => {
    for (const tree of [after(9, true), after(5), after(1)]) {
      const { days, lands: there, last } = momentsOf(tree);
      const at = days.map((one) => one.at);
      expect(at).toEqual(at.toSorted((a, b) => a - b));
      expect(last).toBeGreaterThan(at.at(-1)!);
      expect(last).toBeLessThan(1);
      tree.days.forEach(({ stretch }, i) => expect(there[stretch]).toBeLessThan(at[i]));
    }
  });

  it('un día muy duro no florece, ni aquel en que cayó la bestia', () => {
    const tree = { ...after(4), days: [day(1), day(2, 61), day(3, 60), day(4)] };
    expect(momentsOf(tree).days.map(({ blooms }) => blooms)).toEqual([true, false, true, false]);
    expect(momentsOf({ ...tree, won: true }).days.at(-1)!.blooms).toBe(true);
  });

  it('crece sin parar, y cada día que se vivió deja más en él', () => {
    const tree = after(9, true);
    const steps = [0, 0.15, 0.4, 0.6, 0.8, 1].map((t) => out(tree, t));
    for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeGreaterThan(steps[i - 1]);
    expect(out(after(2), 1)).toBeGreaterThan(out(after(1), 1));
  });

  it('sin haber vivido ni un día también se dibuja', () => {
    expect(out(after(0), 1)).toBeGreaterThan(0);
    expect(momentsOf(after(0)).days).toEqual([]);
  });

  it('el brote sale donde se paró el viaje, y la flor, arriba del todo', () => {
    const top = [after(2), after(5), after(8), after(9, false, true), after(9, true)].map((tree) => crownOf(tree).y);
    expect(top).toEqual(top.toSorted((a, b) => b - a));
    expect(new Set(top).size).toBe(top.length);
  });

  it('la flor y el brote no salen con el tronco: van en su dibujo', () => {
    const { growth } = crownOf(after(9, true)),
      seen = new Uint32Array(growth.pixels.length);
    growth.show(0, seen);
    expect(seen.every((pixel) => pixel === 0)).toBe(true);
  });

  it('todas las tierras caben en el dibujo', () => {
    const { width } = landOf(pieces, Biome.Forest, false);
    for (const { x, y } of LANDS) {
      expect(x - width / 2).toBeGreaterThan(0);
      expect(x + width / 2).toBeLessThan(TREE.width);
      expect(y).toBeLessThan(TREE.height);
    }
  });
});

it('quien guarda una tierra ha caído solo si cayó en este viaje', () => {
  const days = [{ ...day(3), fell: [Boss.NestQueen] }];
  expect([fellIn(days, Biome.Forest), fellIn(days, Biome.Volcano), fellIn([], Biome.Forest)]).toEqual([
    true,
    false,
    false,
  ]);
});

it('una tierra que nadie vio tiene la misma forma con otros colores', () => {
  const [seen, not] = [landOf(pieces, Biome.Ice, false), unseen(landOf(pieces, Biome.Ice, false))];
  expect(not.births).toEqual(seen.births);
  expect(new Set(not.pixels).size).toBeLessThan(new Set(seen.pixels).size);
});

it.each([
  [1280, 720, 2],
  [1920, 1080, 3],
  [960, 540, 1.5],
  [640, 360, 1],
  [400, 300, 1],
])('en %i x %i, un punto del dibujo ocupa %d', (width, height, px) => {
  expect(pixelOf(width, height)).toBe(px);
});
