import type { LayerName } from './drawing.ts';

// How each atlas is written down in packed/. `scripts/arte/pack.ts` writes it and the game reads it, so both
// place the pictures with the same function and nobody has to download where each one is.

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

/**
 * A row is almost the same as the one before, so what is written down is how much it changes: a fifth less to download.
 * Of each pair of numbers, as in `Outline.rows`.
 */
export const rolled = (rows: readonly number[]): number[] => rows.map((n, i) => n - (rows[i - 2] ?? 0));
export function unrolled(rows: readonly number[]): number[] {
  const whole = [...rows];
  for (let i = 2; i < whole.length; i++) whole[i] += whole[i - 2];
  return whole;
}

/** An entity that is not in the first pack: what the game knows of it before its drawings arrive. */
export interface Outline {
  /** Left, top, width and height of what is seen of it, from its feet. */
  body: number[];
  /** Its silhouette: of each row of `body`, where it starts and how wide it is. */
  rows: number[];
  ground?: number[];
  /** The one by which it is known. Whatever is dangerous is known by its colour, also before it is drawn. */
  color: string;
  /** The clips in which it is seen whole. The rest go over it or happen once, and until they arrive they are not seen. */
  clips: string[];
  /** And those that strike a blow, which are not in `clips`. */
  blows: string[];
}

export interface Size {
  width: number;
  height: number;
}

/** In rows, in the order they come. Null if they do not fit in a square of that side. */
export function arrange(
  pictures: readonly Size[],
  side: number,
): { places: (readonly [x: number, y: number])[]; height: number } | null {
  const places: (readonly [number, number])[] = [];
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

export interface Written {
  side: number;
  /** Each height with the widths of the pictures that have it, in the order of `arrange`. */
  pictures: number[][];
  /**
   * In three lists, the number of the picture of each one, and how far its middle and its bottom are from the feet. Of each
   * list, how much is added to the one before.
   */
  frames: number[][];
  /** As they are, but each number of a layer says how much is added to the one before. */
  clips: Record<string, PackedClip>;
}

/** The frames that come one after another differ in 1, and what repeats is what compresses. */
const differences = (list: readonly number[]): number[] => list.map((n, i) => n - (list[i - 1] ?? 0));
function sums(list: readonly number[]): number[] {
  let sum = 0;
  return list.map((n) => (sum += n));
}
const inLayers = (clips: Record<string, PackedClip>, change: (list: number[]) => number[]): Written['clips'] =>
  Object.fromEntries(
    Object.entries(clips).map(([name, clip]) => [
      name,
      {
        ...clip,
        layers: Object.fromEntries(Object.entries(clip.layers).map(([layer, list]) => [layer, change(list)])),
      },
    ]),
  );
const middle = (width: number): number => width >> 1;

export function shorten(
  side: number,
  sizes: readonly Size[],
  frames: readonly PackedFrame[],
  clips: Record<string, PackedClip>,
): Written {
  const pictures: number[][] = [];
  for (const { width, height } of sizes) {
    if (pictures.at(-1)?.[0] !== height) pictures.push([height]);
    pictures.at(-1)!.push(width);
  }
  const numbers = new Map(arrange(sizes, side)!.places.map((place, i) => [place.join(), i]));
  const lists = [
    frames.map(([x, y]) => numbers.get(`${x},${y}`)!),
    frames.map(([, , width, , left]) => left + middle(width)),
    frames.map(([, , , height, , top]) => top + height),
  ];
  return {
    side,
    pictures,
    frames: lists.map(differences),
    clips: inLayers(clips, differences),
  };
}

export function lengthen({ side, pictures, frames, clips }: Written): {
  frames: PackedFrame[];
  clips: Record<string, PackedClip>;
} {
  const sizes = pictures.flatMap(([height, ...widths]) => widths.map((width) => ({ width, height })));
  const { places } = arrange(sizes, side)!;
  const [numbers, middles, bottoms] = frames.map(sums);
  return {
    frames: numbers.map((n, i) => {
      const { width, height } = sizes[n];
      return [...places[n], width, height, middles[i] - middle(width), bottoms[i] - height];
    }),
    clips: inLayers(clips, sums),
  };
}
