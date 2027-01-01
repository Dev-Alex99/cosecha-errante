import { Texture, TextureSource } from 'pixi.js';
import { beforeEach, expect, it } from 'vitest';
import { ARENA_RX, ARENA_RY, BED_PLOTS, HEART_RADIUS, PLOTS, PLOTS_OPEN } from '@ce/shared';
import { flowering, scattered, TRAILS } from '../src/art/land.ts';
import { lantern } from '../src/entities/land.ts';
import { Lanterns } from '../src/render/lanterns.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import { packedClips } from './packed.ts';

const packed = packedClips(new TextureSource({ width: 2048, height: 2048 }));
const COUNT = lantern.places.length;
let sky: { dark: number };
let lanterns: Lanterns;
/** Where there is light, and how much. */
let lit: { x: number; part: number }[];
let asked: string[];

beforeEach(() => {
  sky = { dark: 0 };
  const lights = Object.assign(sky, {
    add: (x: number, _y: number, _light: object, _size: number, part: number) => lit.push({ x, part }),
  });
  const clip = (name: string) => {
    asked.push(name);
    return packed.get(name)!;
  };
  const assets = { sprite: () => Texture.EMPTY, clip };
  lanterns = new Lanterns({ assets, layers: new Layers(), lights, time: 0, frame: 0 } as unknown as Scene);
});
function at(dark: number): number {
  sky.dark = dark;
  lit = [];
  asked = [];
  lanterns.draw();
  expect(asked.filter((name) => name === 'land.lit')).toHaveLength(lit.length);
  return lit.length;
}

it('los faroles se encienden uno a uno al anochecer y se apagan al revés al amanecer', () => {
  expect([at(0), at(0.2)]).toEqual([0, 0]);
  const dusk = Array.from({ length: 101 }, (_, i) => at(i / 100));
  // One more each time, never two at once.
  expect(new Set(dusk.map((n, i) => n - (dusk[i - 1] ?? 0)))).toEqual(new Set([0, 1]));
  expect(at(1)).toBe(COUNT);
  expect(lit.every(({ part }) => part === 1)).toBe(true);
  // The first one to be lit is the last one to go out.
  expect(at(0.26)).toBe(1);
  const near = Math.min(...lantern.places.map(({ x, y }) => Math.hypot(x, y)));
  expect(lantern.places.filter(({ x, y }) => Math.hypot(x, y) === near).map(({ x }) => x)).toContain(lit[0].x);
  expect(lit[0].part).toBeGreaterThan(0);
  expect(lit[0].part).toBeLessThan(0.2);
});

it('el que ha apagado el Hambre Blanca no da luz, y los demás siguen encendidos', () => {
  lanterns.dimmed = [3];
  expect(at(1)).toBe(COUNT - 1);
  lanterns.dimmed = [];
  expect(at(1)).toBe(COUNT);
});

it('los de la granja del menú dan luz de día, y se apagan uno a uno', () => {
  lanterns.kept = 1;
  expect(at(0)).toBe(COUNT);
  const out = Array.from({ length: 101 }, (_, i) => {
    lanterns.kept = 1 - i / 100;
    return at(0);
  });
  expect(new Set(out.map((n, i) => (out[i - 1] ?? COUNT) - n))).toEqual(new Set([0, 1]));
  expect(at(0)).toBe(0);
  // At night all of them are lit, whatever is left of that.
  expect(at(1)).toBe(COUNT);
});

it('ningún farol estorba en una parcela, en el corazón ni fuera de la granja', () => {
  for (const { x, y } of lantern.places) {
    expect(Math.hypot(x / ARENA_RX, y / ARENA_RY)).toBeLessThan(1);
    expect(Math.hypot(x, y)).toBeGreaterThan(HEART_RADIUS + 20);
    for (const plot of PLOTS) expect(Math.max(Math.abs(x - plot.x), Math.abs(y - plot.y))).toBeGreaterThan(14);
  }
});

it('lo que crece en la hierba deja libres las parcelas y es siempre lo mismo', () => {
  const all = scattered();
  expect(all.length).toBeGreaterThan(80);
  expect(scattered()).toEqual(all);
  for (const { x, y } of all) {
    expect(Math.hypot(x / ARENA_RX, y / ARENA_RY)).toBeLessThan(1);
    expect(PLOTS.some((plot) => Math.abs(x - plot.x) < 14 && Math.abs(y - plot.y) < 12)).toBe(false);
    // Nor on a path, whether it is already open or not.
    for (const [x0, y0, x1, y1] of TRAILS) {
      const [left, right] = [Math.min(x0, x1), Math.max(x0, x1)];
      const [top, bottom] = [Math.min(y0, y1), Math.max(y0, y1)];
      const gap = Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom));
      expect(gap).toBeGreaterThan(14);
    }
  }
});

it('un camino llega hasta cada bancal que se abre con el equipo, sin pisarlo ni cruzar otro', () => {
  const first = PLOTS_OPEN[0];
  expect(TRAILS).toHaveLength((PLOTS.length - first) / BED_PLOTS);
  TRAILS.forEach(([, , x, y], bed) => {
    const gaps = PLOTS.map((plot) => Math.max(Math.abs(plot.x - x) - 11, Math.abs(plot.y - y) - 10));
    const near = gaps.map((gap, i) => ({ gap, bed: Math.floor((i - first) / BED_PLOTS) })).filter(({ gap }) => gap < 6);
    expect(near.length).toBeGreaterThan(0);
    expect(new Set(near.map((one) => one.bed))).toEqual(new Set([bed]));
    // Under its edge at most.
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(-2);
  });
});

it('las flores de la bestia contenta no estorban en las parcelas ni en el corazón, y van de dentro afuera', () => {
  const all = flowering();
  expect(all.length).toBeGreaterThan(20);
  // Next to the plots there are too.
  expect(all.some(({ x, y }) => PLOTS.some((plot) => Math.abs(x - plot.x) < 20 && Math.abs(y - plot.y) < 50))).toBe(
    true,
  );
  expect(all.some(({ y }) => PLOTS.some((plot) => Math.abs(y - plot.y) < 21))).toBe(true);
  expect(all.map(({ far }) => far)).toEqual(all.map(({ x, y }) => Math.hypot(x, y)).toSorted((a, b) => a - b));
  for (const [i, { x, y }] of all.entries()) {
    expect(Math.hypot(x / ARENA_RX, y / ARENA_RY)).toBeLessThan(0.93);
    // The heart rises from its roots.
    expect(Math.hypot(x, y + 8)).toBeGreaterThan(33);
    expect(PLOTS.some((plot) => Math.abs(x - plot.x) < 34 && Math.abs(y - plot.y) < 21)).toBe(false);
    // Nor the way to the beds that are not open yet: there, nothing is taken away when they do.
    for (const [x0, y0, x1, y1] of TRAILS) {
      const [near, down] = [
        Math.max(Math.min(x0, x1), Math.min(Math.max(x0, x1), x)),
        Math.max(Math.min(y0, y1), Math.min(Math.max(y0, y1), y)),
      ];
      expect(Math.hypot(x - near, y - down)).toBeGreaterThanOrEqual(19);
    }
    for (const other of all.slice(0, i)) expect(Math.hypot(other.x - x, other.y - y)).toBeGreaterThan(20);
  }
});
