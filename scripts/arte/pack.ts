import { createHash } from 'node:crypto';
import { globSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import createEncoder from '@jsquash/webp/codec/enc/webp_enc.js';
import { defaultOptions } from '@jsquash/webp/meta.js';
import { LAYERS, type EntityDrawing, type LayerName } from '../../packages/client/src/art/drawing.ts';
import { COLORS } from '../../packages/client/src/art/palette.ts';
import { createPicture, messageOf, readColor, readEntity, type DrawnClip, type Picture } from './pictures.ts';

const ART = resolve(import.meta.dirname, '../../packages/client/src/art');
export const DRAWINGS = join(ART, 'drawings');
export const PACKED = join(ART, 'packed');

/** The first one where everything fits is used. Every graphics card of the last ten years takes the largest. */
const SIDES = [128, 256, 512, 1024, 2048];
/** So that no frame shows the border of its neighbour. */
const GAP = 1;

/** Where a frame is in the atlas, and where its corner goes counted from the feet. */
export type PackedFrame = [x: number, y: number, width: number, height: number, left: number, top: number];

export interface PackedClip {
  ticks: number[];
  loop: boolean;
  impact: number | null;
  /** The number of the frame, or -1 if there is nothing to see in it. */
  layers: Partial<Record<LayerName, number[]>>;
}

export interface Atlas {
  frames: PackedFrame[];
  clips: Record<string, PackedClip>;
  sheet: Picture;
}

/** Without its empty borders, or null if there is nothing else. */
function trim({ width, height, data }: Picture): { left: number; top: number; picture: Picture } | null {
  let left = width,
    right = -1,
    top = height,
    bottom = -1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] === 0) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = y;
    }
  if (right < 0) return null;
  const picture = createPicture(right - left + 1, bottom - top + 1);
  for (let y = 0; y < picture.height; y++) {
    const from = ((top + y) * width + left) * 4;
    picture.data.set(data.subarray(from, from + picture.width * 4), y * picture.width * 4);
  }
  return { left, top, picture };
}

/** In rows, the tallest first. Null if they do not fit in a square of that side. */
function arrange(pictures: readonly Picture[], side: number): { places: [number, number][]; height: number } | null {
  const places: [number, number][] = [];
  let x = 0,
    y = 0,
    row = 0;
  for (const { width, height } of pictures) {
    if (x + width > side) {
      x = 0;
      y += row + GAP;
      row = 0;
    }
    if (width > side || y + height > side) return null;
    places.push([x, y]);
    x += width + GAP;
    row = Math.max(row, height);
  }
  return { places, height: y + row };
}

/** Puts every different frame once in a single sheet. The same clips in the same order always give the same. */
export function pack(clips: readonly DrawnClip[]): Atlas {
  const pictures = new Map<string, { picture: Picture; order: number }>();
  const uses: { key: string; frame: PackedFrame; at: (frame: number) => void }[] = [];
  const packed: Atlas['clips'] = {};
  for (const { name, ticks, loop, impact, feet, layers } of clips) {
    const numbers: PackedClip['layers'] = {};
    for (const layer of LAYERS) {
      const frames = layers[layer];
      if (!frames) continue;
      const list = (numbers[layer] = frames.map(() => -1));
      frames.forEach((frame, i) => {
        const trimmed = trim(frame);
        if (!trimmed) return;
        const { left, top, picture } = trimmed;
        const key = `${picture.width}x${picture.height} ${Buffer.from(picture.data).toString('base64')}`;
        if (!pictures.has(key)) pictures.set(key, { picture, order: pictures.size });
        uses.push({
          key,
          frame: [0, 0, picture.width, picture.height, left - feet.x, top - feet.y],
          at: (n) => (list[i] = n),
        });
      });
    }
    packed[name] = { ticks, loop, impact, layers: numbers };
  }

  const sorted = [...pictures].toSorted(
    ([, a], [, b]) => b.picture.height - a.picture.height || b.picture.width - a.picture.width || a.order - b.order,
  );
  const all = sorted.map(([, { picture }]) => picture);
  const side = SIDES.find((s) => arrange(all, s));
  if (side === undefined) throw new Error(`los dibujos no caben en ${SIDES.at(-1)}x${SIDES.at(-1)}: reparte el atlas`);
  const { places, height } = arrange(all, side)!;
  const sheet = createPicture(side, Math.max(1, height));
  const placeOf = new Map<string, [number, number]>();
  sorted.forEach(([key, { picture }], i) => {
    const [x, y] = places[i];
    placeOf.set(key, places[i]);
    for (let row = 0; row < picture.height; row++) {
      const from = row * picture.width * 4;
      sheet.data.set(picture.data.subarray(from, from + picture.width * 4), ((y + row) * side + x) * 4);
    }
  });

  const frames: PackedFrame[] = [];
  const known = new Map<string, number>();
  for (const { key, frame, at } of uses) {
    [frame[0], frame[1]] = placeOf.get(key)!;
    const id = frame.join();
    if (!known.has(id)) known.set(id, frames.push(frame) - 1);
    at(known.get(id)!);
  }
  return { frames, clips: packed, sheet };
}

const require = createRequire(import.meta.url);

/**
 * Without loss. The encoder is WebAssembly, whose numbers are the same on every machine, and the lockfile fixes its
 * version. Not the variant with SIMD, which the package only chooses where there is.
 * With `method` 6 it takes a hundred times longer, and the file is no smaller.
 */
async function encode({ data, width, height }: Picture): Promise<Uint8Array> {
  const wasmBinary = readFileSync(require.resolve('@jsquash/webp/codec/enc/webp_enc.wasm'));
  const encoder = await createEncoder({ noInitialRun: true, wasmBinary });
  const bytes = encoder.encode(data, width, height, { ...defaultOptions, lossless: 1, quality: 100, method: 4 });
  if (!bytes) throw new Error('no se pudo codificar el atlas en WebP');
  return bytes;
}

/** One line for each clip, so that a change can be read. */
function write({ frames, clips }: Atlas, webp: Uint8Array): string {
  const lines = (items: string[]): string => items.map((item) => `\n    ${item}`).join(',');
  return `{
  "webp": "${createHash('sha256').update(webp).digest('hex').slice(0, 16)}",
  "frames": [${lines(frames.map((frame) => JSON.stringify(frame)))}
  ],
  "clips": {${lines(Object.entries(clips).map(([name, clip]) => `${JSON.stringify(name)}: ${JSON.stringify(clip)}`))}
  }
}
`;
}

const ALLOWED: ReadonlySet<number> = new Set([...COLORS].map((color) => numberOf(readColor(color), 0)));

/** The four bytes of a pixel as one number, which is what there is to look up thousands of times. */
function numberOf(data: ArrayLike<number>, at: number): number {
  return data[at] * 2 ** 24 + data[at + 1] * 2 ** 16 + data[at + 2] * 2 ** 8 + data[at + 3];
}

/** Looks at what will be seen and not at what the file says, so that it also counts for a PNG sheet and for the contour. */
export function checkColors({ name, layers }: DrawnClip): void {
  for (const layer of LAYERS)
    layers[layer]?.forEach(({ data, width }, frame) => {
      for (let at = 0; at < data.length; at += 4) {
        if (data[at + 3] === 0 || ALLOWED.has(numberOf(data, at))) continue;
        const color = Buffer.from(data.subarray(at, at + (data[at + 3] === 255 ? 3 : 4))).toString('hex');
        const x = (at / 4) % width,
          y = Math.floor(at / 4 / width);
        throw new Error(
          `${name}: capa ${layer}, fotograma ${frame}, columna ${x}, fila ${y}: #${color} no está en art/palette.ts`,
        );
      }
    });
}

export interface Drawn {
  clips: DrawnClip[];
  provisional: ReadonlySet<string>;
}

/** Reads every drawing. Those that will stay only have colours of the palette. */
export async function draw(folder = DRAWINGS): Promise<Drawn> {
  const clips: DrawnClip[] = [];
  const provisional = new Set<string>();
  // In the order of their letters, not in the one the disk or the language of the system give.
  for (const file of globSync('*.ts', { cwd: folder }).toSorted((a, b) => (a < b ? -1 : 1))) {
    const { default: drawing } = (await import(pathToFileURL(join(folder, file)).href)) as { default?: EntityDrawing };
    if (!drawing) throw new Error(`${file}: falta export default`);
    const entity = basename(file, '.ts');
    const own = readEntity(entity, drawing, folder);
    if (drawing.provisional) provisional.add(entity);
    else own.forEach(checkColors);
    clips.push(...own);
  }
  return { clips, provisional };
}

/** The files of the atlas, by name. */
export async function build(clips: readonly DrawnClip[]): Promise<{ atlas: Atlas; files: Map<string, Uint8Array> }> {
  const atlas = pack(clips);
  const webp = await encode(atlas.sheet);
  const files = new Map([
    ['common.webp', webp],
    ['common.json', new Uint8Array(Buffer.from(write(atlas, webp)))],
  ]);
  return { atlas, files };
}

/** Those that are not on the disk as they should. */
export function outdated(files: ReadonlyMap<string, Uint8Array>, folder = PACKED): string[] {
  const extra = globSync('*', { cwd: folder }).filter((name) => !files.has(name));
  const same = (name: string, bytes: Uint8Array): boolean => {
    try {
      return readFileSync(join(folder, name)).equals(bytes);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
      throw new Error(`${name}: ${messageOf(error)}`, { cause: error });
    }
  };
  return [...extra, ...[...files].filter(([name, bytes]) => !same(name, bytes)).map(([name]) => name)];
}

/** Writes only what changed, so that whoever is watching the files does not reload for nothing. */
export function save(files: ReadonlyMap<string, Uint8Array>, folder = PACKED): string[] {
  const changed = outdated(files, folder);
  mkdirSync(folder, { recursive: true });
  for (const name of changed) {
    const bytes = files.get(name);
    if (bytes) writeFileSync(join(folder, name), bytes);
    else rmSync(join(folder, name));
  }
  return changed;
}
