import { PNG } from 'pngjs';
import { TICK_RATE } from '../../packages/shared/src/index.ts';
import { LAYERS } from '../../packages/client/src/art/drawing.ts';
import { DIGITS } from '../../packages/client/src/art/drawings.ts';
import type { Atlas } from './pack.ts';
import { createPicture, readColor, type Picture } from './pictures.ts';

const MAX_WIDTH = 1600;
const MARGIN = 2;
const HEADER = 30;
const GRASS = readColor('#5f7550');
const PAPER = readColor('#8a8a92');
const LINE = readColor('#6c6c74');
const FRAME = readColor('#1b1b1f');
const BLOW = readColor('#ff3030');
const TEXT = readColor('#ffffff');
/** What docs/arte/luz-nocturna.md leaves far from every light: the ground, and those who walk on it. */
const NIGHT = { ground: [0.27, 0.24, 0.52], body: [0.62, 0.57, 0.82] } as const;
/** The colour of the first player. */
const TEAM = [0x4f / 255, 0x8f / 255, 0xe0 / 255] as const;

type Tint = readonly [number, number, number];

/** Paints a square of `zoom` pixels, over what there was. */
function dot(to: Picture, x: number, y: number, zoom: number, color: ArrayLike<number>): void {
  const alpha = color[3] / 255;
  for (let v = y; v < y + zoom; v++)
    for (let u = x; u < x + zoom; u++) {
      const at = (v * to.width + u) * 4;
      for (let c = 0; c < 3; c++) to.data[at + c] = Math.round(color[c] * alpha + to.data[at + c] * (1 - alpha));
      to.data[at + 3] = 255;
    }
}

function box(to: Picture, x: number, y: number, width: number, height: number, color: ArrayLike<number>): void {
  for (let v = y; v < y + height; v++) for (let u = x; u < x + width; u++) dot(to, u, v, 1, color);
}

/** Numbers only, with the ones of the game. */
function print(to: Picture, x: number, y: number, number: number): void {
  Array.from(String(number)).forEach((digit, i) => {
    Array.from(DIGITS[Number(digit)]).forEach((on, j) => {
      if (on === '1') dot(to, x + (i * 4 + (j % 3)) * 2, y + Math.floor(j / 3) * 2, 2, TEXT);
    });
  });
}

export interface Strip {
  png: Buffer;
  /** What there is in each row, from the top. */
  rows: string[];
}

/**
 * Every frame of a clip side by side, taken from the atlas: together by day and by night, and then each layer. Over each
 * one, its number and the milliseconds when it starts; the one of the blow has a red border.
 */
export function stripOf(name: string, { clips, frames, sheet }: Atlas): Strip {
  const clip = clips[name];
  const layers = LAYERS.filter((layer) => clip.layers[layer]);
  const used = layers.flatMap((layer) => clip.layers[layer]!.filter((n) => n >= 0).map((n) => frames[n]));
  const left = Math.min(0, ...used.map(([, , , , x]) => x)) - MARGIN,
    top = Math.min(0, ...used.map(([, , , , , y]) => y)) - MARGIN,
    width = Math.max(0, ...used.map(([, , w, , x]) => x + w)) + MARGIN - left,
    height = Math.max(0, ...used.map(([, , , h, , y]) => y + h)) + MARGIN - top;
  const count = clip.ticks.length;
  const zoom = Math.max(2, Math.min(8, Math.floor((MAX_WIDTH / count - 4) / width)));
  const cell = { width: width * zoom + 4, height: height * zoom + 4 };
  const plain: Partial<Record<(typeof LAYERS)[number], Tint>> = { team: TEAM };
  const night = NIGHT.body.map((n, c) => n * TEAM[c]) as [number, number, number];
  const rows: { label: string; background: number[]; show: typeof layers; tints: typeof plain }[] = [
    { label: 'todo, de día', background: GRASS, show: layers, tints: plain },
    {
      label: 'todo, de noche y sin luces',
      background: [...GRASS.slice(0, 3).map((n, c) => Math.round(n * NIGHT.ground[c])), 255],
      show: layers,
      tints: { ground: NIGHT.ground, body: NIGHT.body, team: night },
    },
    ...layers.map((layer) => ({ label: layer, background: PAPER, show: [layer], tints: {} })),
  ];
  const out = createPicture(count * cell.width, HEADER + rows.length * cell.height);
  box(out, 0, 0, out.width, out.height, FRAME);

  let ticks = 0;
  for (let i = 0; i < count; i++) {
    const x0 = i * cell.width;
    print(out, x0 + 4, 2, i);
    print(out, x0 + 4, 17, Math.round((ticks * 1000) / TICK_RATE));
    ticks += clip.ticks[i];
    if (i === clip.impact) box(out, x0, HEADER, cell.width, rows.length * cell.height, BLOW);
    rows.forEach(({ background, show, tints }, row) => {
      const y0 = HEADER + row * cell.height;
      box(out, x0 + 2, y0 + 2, cell.width - 4, cell.height - 4, background);
      // Where it stands, so that a jump between frames shows.
      if (background === PAPER) box(out, x0 + 2, y0 + 2 - top * zoom, cell.width - 4, 1, LINE);
      for (const layer of show) {
        const n = clip.layers[layer]![i];
        if (n < 0) continue;
        const [fx, fy, w, h, dx, dy] = frames[n];
        const tint = tints[layer] ?? [1, 1, 1];
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            const from = ((fy + y) * sheet.width + fx + x) * 4;
            const pixel = [0, 1, 2].map((c) => sheet.data[from + c] * tint[c]);
            const at = { x: x0 + 2 + (dx + x - left) * zoom, y: y0 + 2 + (dy + y - top) * zoom };
            if (sheet.data[from + 3] > 0) dot(out, at.x, at.y, zoom, [...pixel, sheet.data[from + 3]]);
          }
      }
    });
  }
  const png = new PNG({ width: out.width, height: out.height });
  png.data = Buffer.from(out.data);
  return { png: PNG.sync.write(png), rows: rows.map(({ label }) => label) };
}
