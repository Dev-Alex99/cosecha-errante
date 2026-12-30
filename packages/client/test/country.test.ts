import { Biome } from '@ce/shared';
import { describe, expect, it } from 'vitest';
import { clouds, growing, paintCountry, type Stamps } from '../src/art/biomes/country.ts';
import { PAINTERS } from '../src/art/biomes/index.ts';
import { ANNEX, SHELL_PICTURE, TILE } from '../src/art/biomes/places.ts';
import { PROGRAMS } from '../src/render/surfaces.ts';
import { BIOME_CARDS } from '../src/entities/biomes/index.ts';
import { LIP, SHELL_H, SHELL_W, TRAILS, TREADS } from '../src/art/land.ts';
import { COLORS } from '../src/art/palette.ts';
import { blank, stamp, type Picture } from '../src/art/pixels.ts';

const NOTHING: Stamps = { fixed: [], small: [], rim: [{ picture: blank(1, 1), left: 0, top: 0 }] };
const at = ({ width, data }: Picture, x: number, y: number): number[] => [
  ...data.subarray((y * width + x) * 4, (y * width + x) * 4 + 4),
];
const hexOf = (color: readonly number[]): string =>
  `#${color
    .slice(0, 3)
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('')}`;

describe.each(Object.entries(PAINTERS))('the country %s', (_, painter) => {
  const { land, shell } = paintCountry(painter, NOTHING);

  it('only has colours of the palette', () => {
    const odd = new Set<string>();
    for (const { data } of [land, shell])
      for (let i = 0; i < data.length; i += 4) {
        const color = hexOf([data[i], data[i + 1], data[i + 2]]);
        if ((data[i + 3] > 0 || data === land.data) && !COLORS.has(color)) odd.add(color);
      }
    expect([...odd]).toEqual([]);
  });

  it('has a land that repeats without a seam', () => {
    // Across the border there are as many changes of colour as between any other two columns or rows.
    const changes = (a: number, across: boolean): number => {
      let count = 0;
      for (let i = 0; i < TILE; i++) {
        const [one, other] = across
          ? [at(land, a, i), at(land, (a + 1) % TILE, i)]
          : [at(land, i, a), at(land, i, (a + 1) % TILE)];
        if (hexOf(one) !== hexOf(other)) count++;
      }
      return count;
    };
    for (const across of [true, false]) {
      const usual = Array.from({ length: 32 }, (__, i) => changes(i * 15, across));
      expect(changes(TILE - 1, across)).toBeLessThanOrEqual(Math.max(...usual) * 1.15);
    }
  });

  it('keeps the outline of the shell, of the legs and of the tail', () => {
    expect(shell).toMatchObject(SHELL_PICTURE);
    const middle = [SHELL_W / 2, (SHELL_H - LIP) / 2] as const;
    expect(at(shell, ...middle)[3]).toBe(255);
    expect(at(shell, 0, 0)[3]).toBe(0);
    for (const { at: corner, width, height } of [ANNEX.leg, ANNEX.tail]) {
      expect(at(shell, corner.x + width / 2, corner.y + height / 2)[3]).toBe(255);
      expect(at(shell, corner.x, corner.y)[3]).toBe(0);
    }
  });

  it('knows what each trail changes, from where it starts to its bed', () => {
    const { x: left, y: top, at: corner } = ANNEX.beds;
    for (const [i, [x0, y0, x1, y1]] of TRAILS.entries()) {
      const seen = [0.55, 0.95].map((part) => {
        const [x, y] = [x0 + (x1 - x0) * part, y0 + (y1 - y0) * part].map(Math.round);
        // One dot may be the same trodden or not, as the snow that a step leaves.
        return Math.max(...[0, 1, 2].map((dx) => at(shell, corner.x + x + dx - left, corner.y + y - top)[3]));
      });
      const first = 1 + i * TREADS;
      expect(seen[0]).toBeGreaterThanOrEqual(first);
      expect(seen[1]).toBeGreaterThan(seen[0]);
      expect(seen[1]).toBeLessThan(first + TREADS);
    }
    // Where nobody ever opens a path.
    expect(at(shell, corner.x, corner.y)[3]).toBe(0);
  });
});

it('puts each thing where it goes, and the last one over the others', () => {
  const dot = (color: number): Picture => ({ width: 1, height: 1, data: new Uint8ClampedArray([color, 0, 0, 255]) });
  const { shell } = paintCountry(PAINTERS[Biome.Forest], {
    fixed: [1, 2].map((color) => ({ stamp: { picture: dot(color), left: 3, top: -5 }, x: 10, y: 20 })),
    small: [
      { many: 5, stamps: [{ picture: dot(3), left: 0, top: 0 }] },
      { many: 5, stamps: [{ picture: dot(4), left: 0, top: 0 }] },
    ],
    rim: [{ picture: dot(5), left: 0, top: 0 }],
  });
  const seen = (x: number, y: number): number => at(shell, x + SHELL_W / 2, y + (SHELL_H - LIP) / 2)[0];
  expect(seen(13, 15)).toBe(2);
  const places = growing();
  expect(places.filter(({ edge }) => edge).every(({ x, y }) => seen(x, y) === 5)).toBe(true);
  const small = places.filter(({ edge }) => !edge);
  expect(new Set(small.map(({ x, y }) => seen(x, y)))).toEqual(new Set([3, 4]));
  expect(small.length).toBeGreaterThan(60);
});

it('a picture put half outside another one does not go round to its other side', () => {
  const on = blank(3, 2);
  const what: Picture = { width: 2, height: 2, data: new Uint8ClampedArray(16).fill(255) };
  stamp(on, what, 2, -1);
  expect([...on.data].map((n, i) => (i % 4 === 3 ? n : 0)).filter((n) => n > 0)).toHaveLength(1);
  expect(at(on, 2, 0)[3]).toBe(255);
});

it('the clouds have every value, and nothing in them ends at a border', () => {
  const { width, height, data } = clouds();
  const reds = Array.from({ length: width * height }, (_, i) => data[i * 4]);
  expect(Math.max(...reds) - Math.min(...reds)).toBeGreaterThan(150);
  for (let y = 0; y < height; y += 16) expect(Math.abs(reds[y * width] - reds[y * width + width - 1])).toBeLessThan(24);
});

it('la tarjeta gráfica sabe cuánto se ha pisado el camino de cada bancal que se abre', () => {
  // With room for fewer, that of the last one would be seen before anybody opens it.
  expect(PROGRAMS.shell(BIOME_CARDS)).toContain(`uniform vec${TRAILS.length} uTrodden;`);
});
