import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import {
  LAYERS,
  type ClipDrawing,
  type PackName,
  type EntityDrawing,
  type Layer,
  type Painted,
  type LayerName,
} from '../../packages/client/src/art/drawing.ts';
import { Sketch } from '../../packages/client/src/art/sketch.ts';

/** Four bytes for each pixel: red, green, blue and alpha. */
export interface Picture {
  width: number;
  height: number;
  data: Uint8Array;
}

/** A clip as it was drawn, with every layer as long as the clip. */
export interface DrawnClip {
  name: string;
  pack: PackName;
  ticks: number[];
  loop: boolean;
  stays: boolean;
  impact: number | null;
  feet: { x: number; y: number };
  layers: Partial<Record<LayerName, Picture[]>>;
}

export const createPicture = (width: number, height: number): Picture => ({
  width,
  height,
  data: new Uint8Array(width * height * 4),
});

/**
 * The same bytes, with one number for each pixel, to go through them four times faster. It is 0 where nothing has been
 * painted, and the order of its bytes is that of the machine: it is only good to compare it with another one.
 */
export const wordsOf = ({ data, width, height }: Picture): Uint32Array =>
  new Uint32Array(data.buffer, data.byteOffset, width * height);

export function readColor(text: string): number[] {
  if (!/^#([\da-f]{6}|[\da-f]{8})$/i.test(text)) throw new Error(`"${text}" no es un color: usa #rrggbb o #rrggbbaa`);
  const bytes = [1, 3, 5].map((i) => parseInt(text.slice(i, i + 2), 16));
  return [...bytes, text.length === 9 ? parseInt(text.slice(7), 16) : 255];
}

function readText(text: string, { size, palette = {} }: EntityDrawing): Picture[] {
  const colors = new Map(Object.entries(palette).map(([letter, color]) => [letter, readColor(color)]));
  const blocks = text
    .trim()
    .split(/\n\s*\n/)
    .map((block) => block.split('\n').map((line) => line.trim().split(/\s+/)));
  const pictures: Picture[] = [];
  for (const rows of blocks) {
    const first = pictures.length;
    if (rows.length !== size.height)
      throw new Error(`fotograma ${first}: tiene ${rows.length} filas y debe tener ${size.height}`);
    rows.forEach((row, y) => {
      if (row.length !== rows[0].length)
        throw new Error(
          `fila ${y} desde el fotograma ${first}: hay ${row.length} fotogramas, y en la primera, ${rows[0].length}`,
        );
      row.forEach((letters, i) => {
        const at = `fotograma ${first + i}, fila ${y}`;
        if (letters.length !== size.width)
          throw new Error(`${at}: mide ${letters.length} y debe medir ${size.width}: ${letters}`);
        const picture = (pictures[first + i] ??= createPicture(size.width, size.height));
        for (let x = 0; x < size.width; x++) {
          if (letters[x] === '.') continue;
          const color = colors.get(letters[x]);
          if (!color) throw new Error(`${at}: la letra "${letters[x]}" no está en la paleta`);
          picture.data.set(color, (y * size.width + x) * 4);
        }
      });
    });
  }
  return pictures;
}

function readSheet(file: string, frames: number, { width, height }: EntityDrawing['size']): Picture[] {
  const sheet = PNG.sync.read(readFileSync(file));
  const columns = sheet.width / width,
    rows = sheet.height / height;
  if (!Number.isInteger(columns) || !Number.isInteger(rows))
    throw new Error(`mide ${sheet.width}x${sheet.height}, que no se reparte en fotogramas de ${width}x${height}`);
  if (frames > columns * rows) throw new Error(`solo caben ${columns * rows} fotogramas, no ${frames}`);
  return Array.from({ length: frames }, (_, i) => {
    const picture = createPicture(width, height);
    const left = (i % columns) * width,
      top = Math.floor(i / columns) * height;
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const from = ((top + y) * sheet.width + left + x) * 4;
        // The colour of what cannot be seen depends on the program that wrote it.
        if (sheet.data[from + 3] > 0) picture.data.set(sheet.data.subarray(from, from + 4), (y * width + x) * 4);
      }
    return picture;
  });
}

function readPainted(painted: Painted, { size }: EntityDrawing): Picture {
  const { width, height } = painted;
  if (width !== size.width || height !== size.height)
    throw new Error(`mide ${width}x${height} y debe medir ${size.width}x${size.height}`);
  const picture = createPicture(width, height);
  const words = wordsOf(picture),
    known = new Map<string, number>();
  const paint = (color: string, i: number): void => {
    let word = known.get(color);
    if (word === undefined) {
      picture.data.set(readColor(color), i * 4);
      known.set(color, (word = words[i]));
    }
    words[i] = word;
  };
  // A sketch knows where it has something.
  if (painted instanceof Sketch) painted.each((color, _x, _y, i) => paint(color, i));
  else
    painted.pixels.forEach((color, i) => {
      if (color) paint(color, i);
    });
  return picture;
}

function readLayer(layer: Layer, drawing: EntityDrawing, folder: string): Picture[] {
  if (typeof layer === 'string') return readText(layer, drawing);
  if ('pixels' in layer) return [readPainted(layer, drawing)];
  if (!('png' in layer)) return layer.flatMap((part) => readLayer(part, drawing, folder));
  try {
    return readSheet(join(folder, layer.png), layer.frames, drawing.size);
  } catch (cause) {
    throw new Error(`${layer.png}: ${messageOf(cause)}`, { cause });
  }
}

export const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Paints the contour in the body, around everything that stands up. */
function addOutline(layers: DrawnClip['layers'], color: string, { width, height }: EntityDrawing['size']): void {
  const ink = readColor(color);
  layers.body?.forEach((body, i) => {
    const painted = new Uint8Array(width * height);
    let from = painted.length,
      to = -1;
    for (const picture of [body, layers.team?.[i], layers.glow?.[i]]) {
      if (!picture) continue;
      const words = wordsOf(picture);
      for (let at = 0; at < words.length; at++) {
        if (words[at] === 0) continue;
        painted[at] |= picture.data[at * 4 + 3];
        if (at < from) from = at;
        if (at > to) to = at;
      }
    }
    // Only the rows where something is painted, and those that touch them.
    const top = Math.max(0, Math.floor(from / width) - 1),
      bottom = Math.min(height - 1, Math.floor(to / width) + 1);
    const solid = (x: number, y: number): boolean => painted[y * width + x] > 0;
    const contour: number[] = [];
    for (let y = top; y <= bottom; y++)
      for (let x = 0; x < width; x++) {
        if (solid(x, y)) {
          if (x === 0 || y === 0 || x === width - 1 || y === height - 1)
            throw new Error(`fotograma ${i}: toca el borde en la columna ${x}, fila ${y}, y el contorno no cabe`);
        } else if (
          (x > 0 && solid(x - 1, y)) ||
          (x < width - 1 && solid(x + 1, y)) ||
          (y > 0 && solid(x, y - 1)) ||
          (y < height - 1 && solid(x, y + 1))
        )
          contour.push(y * width + x);
      }
    for (const at of contour) body.data.set(ink, at * 4);
  });
}

function readClip(name: string, clip: ClipDrawing, drawing: EntityDrawing, folder: string): DrawnClip {
  const layers: DrawnClip['layers'] = {};
  for (const layer of LAYERS) {
    const source = clip[layer];
    if (source === undefined) continue;
    try {
      layers[layer] = readLayer(source, drawing, folder);
    } catch (cause) {
      throw new Error(`capa ${layer}: ${messageOf(cause)}`, { cause });
    }
  }
  const frames = Math.max(0, ...Object.values(layers).map((pictures) => pictures.length));
  if (frames === 0) throw new Error('no tiene ningún dibujo');
  for (const layer of LAYERS) {
    const pictures = layers[layer];
    if (!pictures || pictures.length === frames) continue;
    if (pictures.length !== 1)
      throw new Error(`capa ${layer}: tiene ${pictures.length} fotogramas; deben ser ${frames}, o uno para todos`);
    // Copies, because each frame gets its own contour.
    layers[layer] = Array.from({ length: frames }, () => ({ ...pictures[0], data: pictures[0].data.slice() }));
  }
  if (drawing.outline !== undefined && clip.outline !== false) addOutline(layers, drawing.outline, drawing.size);

  const ticks =
    typeof clip.ticks === 'number' ? Array.from({ length: frames }, () => clip.ticks as number) : clip.ticks;
  if (ticks.length !== frames) throw new Error(`ticks dice ${ticks.length} duraciones y hay ${frames} fotogramas`);
  if (ticks.some((n) => !(n > 0))) throw new Error('cada fotograma debe durar más de 0 ticks');
  const { impact = null, loop = false, stays = false, pack = drawing.pack } = clip;
  if (impact !== null && !(Number.isInteger(impact) && impact >= 0 && impact < frames))
    throw new Error(`impact es ${impact} y los fotogramas van de 0 a ${frames - 1}`);
  if (impact !== null && loop) throw new Error('un clip con golpe no puede repetirse');
  if (pack !== drawing.pack && (loop || stays || impact !== null))
    throw new Error(`solo puede ir en otra parte (${pack}) lo que pasa una vez y no se echa de menos`);
  return { name, pack, ticks: [...ticks], loop, stays, impact, feet: drawing.feet, layers };
}

/** Every clip of an entity. Throws saying which clip, layer and frame is wrong. */
export function readEntity(entity: string, drawing: EntityDrawing, folder: string): DrawnClip[] {
  return Object.entries(drawing.clips).map(([key, clip]) => {
    const name = `${entity}.${key}`;
    try {
      return readClip(name, clip, drawing, folder);
    } catch (cause) {
      throw new Error(`${name}: ${messageOf(cause)}`, { cause });
    }
  });
}
