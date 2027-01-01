import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BARN, BIOMES, Biome } from '@ce/shared';
import { biomeNews, newsOf } from '../src/alerts.ts';
import { INK, RAMPS } from '../src/art/palette.ts';
import { ROAD_CARDS } from '../src/entities/gifts.ts';
import { CROP_CARDS } from '../src/entities/index.ts';
import { PASS_NEWS } from '../src/entities/passing.ts';
import { GROUND, Growth, lineThrough } from '../src/growth/brush.ts';
import { peopled } from '../src/growth/journey.ts';
import { carve, glyphsOf } from '../src/growth/letters.ts';
import { Beads } from '../src/growth/limbs.ts';
import { Living, growAll, soon } from '../src/growth/living.ts';
import { shadeOf } from '../src/growth/menu.ts';
import { print } from '../src/growth/print.ts';
import { BARK, BEAD_COLORS, PALE, PINK, VINE } from '../src/growth/pieces.ts';

/** What is on each canvas, as the browser would have it. */
class Canvas {
  width = 0;
  height = 0;
  className = '';
  style = { setProperty() {} };
  puts: { image: ImageData; x: number }[] = [];
  children: Canvas[] = [];
  getContext(): object {
    return { putImageData: (image: ImageData, x: number) => void this.puts.push({ image, x }) };
  }
  append(...more: Canvas[]): void {
    this.children.push(...more);
  }
}
let calm: boolean;
beforeEach(() => {
  calm = false;
  vi.stubGlobal('document', { createElement: () => new Canvas() });
  vi.stubGlobal('matchMedia', () => ({ matches: calm }));
  vi.stubGlobal(
    'ImageData',
    class {
      readonly data: Uint8ClampedArray;
      readonly width: number;
      readonly height: number;
      constructor(width: number, height: number) {
        this.width = width;
        this.height = height;
        this.data = new Uint8ClampedArray(4 * width * height);
      }
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

const count = (pixels: Uint32Array): number => pixels.reduce((sum, pixel) => sum + Number(pixel !== 0), 0);
const shown = (growth: Growth, t: number): Uint32Array => {
  const on = new Uint32Array(growth.pixels.length);
  growth.show(t, on);
  return on;
};
const root = (): Growth =>
  new Growth(60, 12).root({
    line: lineThrough([
      [2, 6],
      [57, 6],
    ]),
    wide: [3, 2],
    tones: BARK,
  });

it('lo que crece sale desde donde nace, sin nada antes y entero al final', () => {
  const growth = root();
  expect(count(shown(growth, 0))).toBe(0);
  const parts = [0.25, 0.5, 0.75, 1].map((t) => shown(growth, t));
  const sizes = parts.map(count);
  expect(sizes).toEqual(sizes.toSorted((a, b) => a - b));
  expect(parts[3]).toEqual(growth.pixels);
  // Half way, there is nothing in its last third, and its beginning is as it will stay.
  const at = (pixels: Uint32Array, x: number): number[] => Array.from({ length: 12 }, (_, y) => pixels[y * 60 + x]);
  expect(at(parts[1], 45).every((pixel) => pixel === 0)).toBe(true);
  expect(at(parts[1], 8)).toEqual(at(parts[3], 8));
});

it('todo lleva su contorno, y lo que se sale del dibujo no aparece por el otro lado', () => {
  const growth = root();
  const ink = new Growth(1, 1);
  ink.dot(0, 0, INK);
  const edge = Array.from({ length: 60 }, (_, x) => {
    const column = Array.from({ length: 12 }, (_, y) => growth.pixels[y * 60 + x]).filter(Boolean);
    return column.length === 0 || (column[0] === ink.pixels[0] && column.at(-1) === ink.pixels[0]);
  });
  expect(edge.every(Boolean)).toBe(true);
  const small = new Growth(4, 4);
  small.disc(4, 1, 1, INK);
  expect(count(small.pixels)).toBe(1);
  small.disc(-1, 1, 1, INK);
  expect(count(small.pixels)).toBe(2);
  for (const y of [-3, 6]) small.disc(2, y, 1, INK);
  expect(count(small.pixels)).toBe(2);
});

it('lo que se escribe letra a letra sale como se escribe, y un punto no pinta nada', () => {
  const colors = { a: RAMPS.leaf[2], b: RAMPS.heart[2] };
  const drawn = new Growth(4, 3).stamp('ab.\n.b.', 1, 1, colors);
  const [a, b] = Object.values(colors).map((color) => {
    const one = new Growth(1, 1);
    one.dot(0, 0, color);
    return one.pixels[0];
  });
  expect(Array.from(drawn.pixels)).toEqual([0, 0, 0, 0, 0, a, b, 0, 0, 0, b, 0]);
});

it('un color es el mismo que en la paleta', () => {
  const one = new Growth(1, 1);
  one.dot(0, 0, RAMPS.leaf[2]);
  const [r, g, b, a] = new Uint8Array(one.pixels.buffer);
  expect(`#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`).toBe(RAMPS.leaf[2]);
  expect(a).toBe(255);
});

it('hay letras para todo lo que se dice en grande, con sus acentos', () => {
  const nights = Array.from({ length: 30 }, (_, day) => [
    newsOf({ type: 0, x: 0, y: 0, a: day, target: 0 }, false, true),
    ['', 0, `Noche ${day}`] as const,
    ['', 0, `Día ${day}`] as const,
  ]).flat();
  const biomes = Object.keys(BIOMES).map((id) => biomeNews(Number(id) as 0, 1));
  const words = [...nights, ...Object.values(PASS_NEWS), ...biomes].flatMap((news) => news?.[2] ?? []);
  expect(words).toContain('Última noche');
  const carved = words.map((word) => glyphsOf(word).filter(({ wide }) => wide > 0).length);
  expect(carved).toEqual(words.map((word) => word.length));
  expect(glyphsOf('Ú')[0].strokes).toHaveLength(glyphsOf('U')[0].strokes.length + 1);
  expect(() => glyphsOf('@')).toThrow('@');
});

it('están todas las letras del español y los números, para quien quiera decir otra cosa', () => {
  const all = 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZÁÉÍÓÚ0123456789¡!';
  const glyphs = glyphsOf(all);
  expect(glyphs).toHaveLength(all.length);
  expect(new Set(glyphs.map(({ strokes }) => strokes.join())).size).toBe(all.length);
});

it('una palabra cabe en el ancho que hay, y crece letra a letra', () => {
  const wood = { tones: PALE, leaves: VINE, petals: PINK };
  const [wide, narrow] = [600, 160].map((widest) => carve('Última noche', wood, 40, widest)!);
  expect(wide.width).toBeLessThanOrEqual(600);
  expect(narrow.width).toBeLessThanOrEqual(161);
  expect(narrow.height).toBeLessThan(wide.height);
  const early = shown(wide, 0.35);
  const half = (from: number, to: number): number =>
    count(early.filter((_, i) => i % wide.width >= from * wide.width && i % wide.width < to * wide.width));
  expect(half(0, 0.3)).toBeGreaterThan(20);
  expect(half(0.8, 1)).toBe(0);
  // Each letter in its own place, up to the last one.
  const end = shown(wide, 1).filter((_, i) => i % wide.width > 0.85 * wide.width);
  expect(count(end)).toBeGreaterThan(100);
});

it('sobre una tilde no nace nada: en VOLCÁN se lee entera', () => {
  const wood = { tones: PALE, leaves: VINE, petals: PINK };
  const leaves: number[] = [];
  for (const word of ['Volcán', 'Día 4', 'Última noche', 'Ñ', '¡Amaneció!']) {
    const grown = carve(word, wood, 40, 900)!;
    // What goes over the letters: only the marks get so high.
    const over = Math.floor(grown.width * Math.floor(grown.height * (5 / 24)));
    expect(count(shown(grown, 1).slice(0, over))).toBeGreaterThan(8);
    const isGreen = (pixel: number): boolean => VINE.slice(1).some((tone) => toPixel(tone) === pixel);
    expect(shown(grown, 1).slice(0, over).filter(isGreen)).toHaveLength(0);
    // The rest of the word has its leaves.
    if (word.length > 4) leaves.push(count(shown(grown, 1).filter(isGreen)));
  }
  expect(Math.min(...leaves)).toBeGreaterThan(0);
});

it('una cifra sale entera: un 4 a medio tallar se leería como un 1', () => {
  const wood = { tones: PALE, leaves: VINE, petals: PINK };
  for (const number of ['4', '2', '9']) {
    const grown = carve(number, wood, 40, 900)!;
    /** How wide and how high is what is seen. */
    const size = (t: number): number[] => {
      const there = [...shown(grown, t)].flatMap((pixel, i) => (pixel ? [i] : []));
      if (there.length === 0) return [];
      const [xs, ys] = [there.map((i) => i % grown.width), there.map((i) => Math.floor(i / grown.width))];
      return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
    };
    const first = Array.from({ length: 255 }, (_, i) => size(i / 254)).find((one) => one.length > 0)!,
      whole = size(1);
    expect(first[0] / whole[0]).toBeGreaterThan(0.6);
    expect(first[1] / whole[1]).toBeGreaterThan(0.6);
  }
});

it('donde las letras no se leerían no hay letras, y donde no hay ni sitio, tampoco', () => {
  const wood = { tones: PALE, leaves: VINE, petals: PINK };
  expect([90, 1, 0, -17].map((widest) => carve('Noche 2', wood, 40, widest) === null)).toEqual([
    false,
    true,
    true,
    true,
  ]);
});

it('un adorno que falla al crecer se deja, se dice una vez y no para a los demás', () => {
  const reported = vi.fn<(error: unknown) => void>();
  vi.stubGlobal('reportError', reported);
  const [broken, sound] = [new Living(root()), new Living(root())];
  const failure = new Error('no canvas');
  vi.spyOn((broken.el as unknown as Canvas).puts, 'push').mockImplementation(() => {
    throw failure;
  });
  broken.turn(true);
  sound.turn(true);
  const { puts } = sound.el as unknown as Canvas;
  growAll(0.1);
  growAll(0.1);
  expect(puts).toHaveLength(2);
  expect(reported.mock.calls).toEqual([[failure]]);
  growAll(9);
});

it('lo vivo solo se pinta mientras crece o se va, y para quien pide calma, de una vez', () => {
  const living = new Living(root());
  const canvas = living.el as unknown as Canvas;
  const now = (): number => count(new Uint32Array(canvas.puts.at(-1)!.image.data.buffer));
  const whole = count(root().pixels);
  living.turn(true, 0.5, 0.1);
  growAll(0.1);
  expect(canvas.puts).toHaveLength(0);
  growAll(0.2);
  expect(now()).toBeGreaterThan(0);
  expect(now()).toBeLessThan(whole);
  growAll(1);
  expect(now()).toBe(whole);
  const { length } = canvas.puts;
  growAll(1);
  living.turn(true);
  growAll(1);
  expect(canvas.puts).toHaveLength(length);
  // It is taken back half way.
  living.turn(false, 1);
  growAll(0.5);
  living.turn(true, 1);
  growAll(1);
  expect(now()).toBe(whole);
  // What sprouts starts again from nothing, and takes what it is told.
  const after = (seconds: number): number => {
    living.sprout(seconds);
    expect(now()).toBe(0);
    growAll(0.2);
    return now();
  };
  const [slow, fast] = [after(2), after(0.4)];
  expect(slow).toBeGreaterThan(0);
  expect(fast).toBeGreaterThan(slow);
  calm = true;
  living.turn(false);
  expect(now()).toBe(0);
});

it('el almacén pinta cada sitio con lo que hay en él, y solo los que cambian', () => {
  const box = new Canvas();
  const beads = new Beads(box as unknown as HTMLElement);
  const [row] = box.children;
  const change = (stock: number[]): number[] => {
    row.puts.length = 0;
    beads.set(stock, BARN);
    return row.puts.map(({ x }) => x / 12);
  };
  expect(change([5, 3, 2])).toHaveLength(BARN);
  const [corn, chili] = [row.puts[0].image, row.puts[5].image];
  expect(corn).not.toBe(chili);
  expect(change([5, 3, 2])).toEqual([]);
  // The last grain of corn goes: what follows moves one place, and only its borders change.
  expect(change([4, 3, 2])).toEqual([4, 7, 9]);
  expect(row.puts[0].image).toBe(chili);
  expect(change([0, 0, 0])).toHaveLength(9);
  expect(change([0, 0, 1])).toEqual([0]);
});

it('lo que está bajo el hielo va detrás del resto, con su escarcha, y no quita sitios', () => {
  const box = new Canvas();
  const beads = new Beads(box as unknown as HTMLElement);
  const [row] = box.children;
  beads.set([1, 0, 1], BARN);
  const [corn, pumpkin, empty] = row.puts.map(({ image }) => image);
  row.puts.length = 0;
  beads.set([1, 0, 1], BARN - 3, [2, 0, 1]);
  expect(row.puts.map(({ x }) => x / 12)).toEqual([2, 3, 4]);
  const [first, second, third] = row.puts.map(({ image }) => image);
  expect(first).toBe(second);
  expect(new Set([corn, pumpkin, empty, first, third]).size).toBe(5);
});

it('cada cultivo tiene su cuenta, del tamaño y con los colores que se saben pintar', () => {
  for (const { bead } of Object.values(CROP_CARDS)) {
    const rows = bead.trim().split(/\s+/);
    expect(rows.map((row) => row.length)).toEqual([6, 6, 6, 6, 6, 6]);
    expect(Array.from(rows.join('')).filter((letter) => letter !== '.' && !(letter in BEAD_COLORS))).toEqual([]);
  }
});

/** As it is kept. */
function toPixel(color: string): number {
  const one = new Growth(1, 1);
  one.dot(0, 0, color);
  return one.pixels[0];
}

describe('la estampa de una tierra', () => {
  const behind = ROAD_CARDS[Biome.Ice];
  const empty = print(Biome.Ice, behind, () => {});
  const at = (x: number, y: number): number => empty.pixels[y * empty.width + x];
  const oneOf = (tones: readonly string[]): number[] => tones.map(toPixel);
  const last = empty.width - 1;

  it('tiene marco, sin esquinas, y dentro cielo, suelo y tierra, de arriba abajo', () => {
    // From its top left corner, along both edges.
    expect([at(0, 5), at(1, 5), at(0, 6), at(last, 5)]).toEqual([0, 0, 0, 0]);
    for (const [x, y] of [
      [2, 5],
      [0, 7],
      [last, 30],
    ])
      expect(at(x, y)).toBe(toPixel(INK));
    for (const [x, y] of [
      [3, 6],
      [1, 30],
      [last - 1, 30],
    ])
      expect(at(x, y)).toBe(toPixel(RAMPS.linen[3]));
    const inside = (from: number, to: number): Set<number> => {
      const all = new Set<number>();
      for (let y = from; y < to; y++) for (let x = 2; x < last - 1; x++) all.add(at(x, y));
      return all;
    };
    expect(inside(7, GROUND - 4)).toEqual(new Set(oneOf(behind.sky)));
    // Where nothing else reaches: under the lowest of its edge and over the highest of what is under it.
    expect(inside(GROUND, GROUND + 1)).toEqual(new Set(oneOf([behind.floor[3], behind.floor[2]])));
    expect(inside(GROUND + 6, empty.height)).toEqual(new Set(oneOf([behind.earth])));
  });

  it('sale de abajo arriba, con la tierra y quien espera en ella delante', () => {
    const births = [6, 30, empty.height - 1].map((y) => empty.births[y * empty.width + 40]);
    expect(births).toEqual(births.toSorted((a, b) => b - a));
    expect(new Set(births).size).toBe(3);
    // The scene stands on the left, and who waits, on the right.
    const all = print(Biome.Ice, behind, peopled);
    const changed = (from: number, to: number): boolean =>
      all.pixels.some((pixel, i) => pixel !== empty.pixels[i] && i % all.width >= from && i % all.width < to);
    expect([changed(0, 41), changed(56, 82)]).toEqual([true, true]);
  });
});

it('the shadow behind the menu goes down in five steps, and only its slope has to be worked out', () => {
  for (const [width, ends] of [
    [80, 60],
    [80, 200],
    [10, 60],
  ] as const) {
    const { data } = shadeOf({ width, height: 48 }, ends);
    const pixels = new Uint32Array(data.buffer);
    const dark = (x: number, y: number): number => pixels[y * width + x] >>> 24;
    // As if each point was worked out.
    const wave = (x: number, y: number): number => Math.sin(y * 0.03 + x * 0.05) * 0.07;
    for (let y = 0; y < 48; y++)
      for (let x = 0; x < width; x++) {
        const deep = Math.min(1, Math.max(0, 1 - (x - ends * 0.55) / (ends * 0.45) + wave(x, y)));
        const [low, high] = [Math.floor(deep * 5), Math.min(5, Math.ceil(deep * 5))];
        expect([low * 44, high * 44], `${x}, ${y}`).toContain(dark(x, y));
      }
    expect(new Set(pixels.map((pixel) => pixel >>> 24)).size).toBe(ends === 60 && width === 80 ? 6 : 1);
    expect(dark(0, 0)).toBe(220);
  }
});

it('lo que aún no se ve se dibuja un trozo por cuadro, en su orden', () => {
  const drawn: number[] = [];
  for (const i of [1, 2, 3]) soon(() => drawn.push(i));
  expect(drawn).toEqual([]);
  growAll(0);
  expect(drawn).toEqual([1]);
  growAll(0);
  growAll(0);
  growAll(0);
  expect(drawn).toEqual([1, 2, 3]);
});
