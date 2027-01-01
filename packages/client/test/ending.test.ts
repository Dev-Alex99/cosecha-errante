import { describe, expect, it, vi } from 'vitest';
import { Biome, Boss, Feat, type DayTale } from '@ce/shared';
import { LANDS, TREE, crownOf, fellIn, honourOf, momentsOf, treeOf, unseen, type Tree } from '../src/growth/ending.ts';
import { pixelOf } from '../src/growth/end.ts';
import { RAMPS } from '../src/art/palette.ts';
import { hamletOf, landOf, queenOf } from '../src/growth/apart.ts';
import { toPixel, type Growth } from '../src/growth/brush.ts';
import * as journey from '../src/growth/journey.ts';
import { BARK, BLUE, DRY, PINK, RED } from '../src/growth/pieces.ts';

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

/** Where those colours are. */
function placesOf({ pixels, width }: Growth, ...colours: readonly string[]): { x: number; y: number }[] {
  const wanted = new Set(colours.map(toPixel));
  return Array.from(pixels.keys())
    .filter((i) => wanted.has(pixels[i]))
    .map((i) => ({ x: i % width, y: Math.floor(i / width) }));
}
const NIGHT = RAMPS.hide[1];

describe('el árbol del viaje', () => {
  it('da flores del color de cada tierra, y solo de las que se vieron', () => {
    const seen = (tree: Tree): boolean[] =>
      [PINK, BLUE, RED].map((petals) => placesOf(treeOf(tree), petals[1], petals[2]).length > 0);
    expect(seen(after(3))).toEqual([true, false, false]);
    expect(seen(after(5))).toEqual([true, true, false]);
    expect(seen(after(9, true))).toEqual([true, true, true]);
  });

  it('un día da más flores cuanto más se cosechó, y hojas secas por lo que despertó', () => {
    const second = (more: Partial<DayTale>): Growth =>
      treeOf({ ...after(3, true), days: [day(1), { ...day(2), ...more }, day(3)] });
    const count = (growth: Growth, tones: readonly string[]): number => placesOf(growth, ...tones).length;
    expect(count(second({ harvested: 5 }), PINK)).toBeGreaterThan(count(second({ harvested: 0, saved: 0 }), PINK));
    const dry = [0, 1, 3, 9].map((awakened) => count(second({ awakened }), DRY));
    expect(dry[1]).toBeGreaterThan(dry[0]);
    expect(dry[2]).toBeGreaterThan(dry[1]);
    // More than three would not be seen.
    expect(dry[3]).toBe(dry[2]);
  });

  it('un día muy duro deja una rama seca y sin flores', () => {
    const only = (life: number): Growth => treeOf({ ...after(1, true), days: [{ ...day(1, life), awakened: 0 }] });
    expect(placesOf(only(0), ...PINK).length).toBeGreaterThan(0);
    expect(placesOf(only(0), ...DRY)).toEqual([]);
    expect(placesOf(only(99), ...PINK)).toEqual([]);
    expect(placesOf(only(99), ...DRY).length).toBeGreaterThan(0);
  });

  it('lo que no se vio queda a oscuras: menos cuanto más lejos se llegó, y nada al ganar', () => {
    const dark = [after(2), after(5), after(8), after(9, true)].map((tree) => placesOf(treeOf(tree), NIGHT).length);
    expect(dark[0]).toBeGreaterThan(dark[1]);
    expect(dark[1]).toBeGreaterThan(dark[2]);
    expect(dark[3]).toBe(0);
  });

  it('el tronco acaba donde se paró el viaje, y las raíces dejan sitio a lo que se dice de cada quien', () => {
    const top = (tree: Tree): number =>
      Math.min(...placesOf(treeOf(tree), ...BARK).flatMap(({ x, y }) => (Math.abs(x - TREE.middle) < 6 ? [y] : [])));
    expect(top(after(2))).toBeGreaterThan(top(after(5)));
    expect(top(after(5))).toBeGreaterThan(top(after(9, true)));
    const reach = (tree: Tree): number =>
      Math.min(...placesOf(treeOf(tree), ...BARK).flatMap(({ x, y }) => (y > TREE.foot ? [x] : [])));
    for (const tree of [after(9), after(9, true)]) expect(reach(tree)).toBeGreaterThan(210);
  });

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

it('cada tierra suelta lleva su suelo, su paisaje y a quien la guarda, y el pueblo y la Reina van aparte', () => {
  const scene = vi.fn<(typeof journey.SCENES)[typeof Biome.Ice]>(),
    lent = {
      ...pieces,
      SCENES: { ...journey.SCENES, [Biome.Ice]: scene },
      hill: vi.fn<typeof journey.hill>(),
      boss: vi.fn<typeof journey.boss>(),
      village: vi.fn<typeof journey.village>(),
    };
  const land = landOf(lent, Biome.Ice, true);
  for (const one of [scene, lent.hill, lent.boss]) expect(one).toHaveBeenCalledOnce();
  expect(lent.hill.mock.calls[0][3]).toBe(journey.FLOORS[Biome.Ice]);
  expect(lent.boss.mock.calls[0]).toEqual([land, Biome.Ice, expect.any(Number), true, expect.anything()]);
  queenOf(lent, false);
  expect(lent.boss.mock.calls[1]).toEqual([expect.anything(), Biome.Forest, expect.any(Number), false, [0, 1]]);
  hamletOf(lent, 'half');
  expect(lent.village.mock.calls[0][2]).toBe('half');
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

it('los ocho sombreros caben a la vez en el árbol, cada uno en su flor y sin pisar a otro', () => {
  const all = Object.values(Feat).map((_, i) => honourOf(i, PINK));
  expect(all).not.toContain(null);
  const places = all.map((one) => one!.at);
  for (const [i, a] of places.entries())
    for (const b of places.slice(0, i)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(30);
  for (const { x, y } of places) {
    expect(Math.min(x, TREE.width - x)).toBeGreaterThan(100);
    expect(y).toBeGreaterThan(70);
  }
});
