import { INK, RAMPS } from '../art/palette.ts';
import { Growth, lineThrough, type Point } from './brush.ts';
import { carve } from './letters.ts';
import { Living, adorn, growingFor, soon, withdraw } from './living.ts';
import { BARK, PALE, PINK, VINE } from './pieces.ts';

// The menu comes out of the beast: a root from its heart goes under the name of the game and down the edge of the screen,
// and from it hangs, with its flower, each thing that can be chosen. What is read is text of the page, in its place, and
// all of this is drawn around it.

/** In the pixels of what grows, from the corner of the window. */
export interface Spot {
  x: number;
  y: number;
}
export interface Room {
  /** Of the window. */
  width: number;
  height: number;
  /** Of the beast: where the root comes out. */
  heart: Spot;
  /** What is carved at the top, a row for each one: where, how tall its letters may be and how wide all of it. */
  name: Spot & { high: number; wide: number; words: readonly string[] };
  /** How much a unit of the world takes. */
  unit: number;
  /** Where the root goes along the edge, and how far down it bends. */
  edge: Spot;
  /** In which column all that is written ends: the root goes down to the heart past it, if there is room. */
  clear: number;
  /** In which column the shadow behind what is written ends. */
  shade: number;
  /** The middle of the flower of each thing that can be chosen. */
  buds: readonly Spot[];
}

/** From one row of what is carved to the next, in heights of its letters. */
const ROW = 1.36;
/** How much its slope waves, and how dark each of its steps is. */
const WAVE = 0.07,
  DARK = 44;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Shadow in steps, without a soft edge, so that what is written over the land can be read. `ends`: in which column. */
export function shadeOf({ width, height }: Pick<Room, 'width' | 'height'>, ends: number): ImageData {
  const image = new ImageData(Math.ceil(width), Math.ceil(height)),
    pixels = new Uint32Array(image.data.buffer);
  // Before the slope it is all as dark as it gets, and past it there is nothing. That is most of the window.
  const from = Math.max(0, Math.floor(ends * (0.55 - WAVE * 0.45))),
    to = Math.min(image.width, Math.ceil(ends * (1 + WAVE * 0.45)));
  for (let y = 0; y < image.height; y++) {
    pixels.fill(((5 * DARK) << 24) | SHADE, y * image.width, y * image.width + Math.min(from, image.width));
    for (let x = from; x < to; x++) {
      const deep = Math.max(
        0,
        Math.min(1, 1 - (x - ends * 0.55) / (ends * 0.45) + Math.sin(y * 0.03 + x * 0.05) * WAVE),
      );
      const step = Math.min(5, Math.floor(deep * 5 + BAYER[(y % 4) * 4 + (x % 4)] / 16));
      pixels[y * image.width + x] = ((step * DARK) << 24) | SHADE;
    }
  }
  return image;
}
/** `INK`, as the pixels of a canvas are written. */
const SHADE = Number.parseInt((INK.slice(1).match(/../g) ?? []).toReversed().join(''), 16);

/** Leaves of the root: how far along it, on which side, how long, and whether it is a flower. */
const SPROUTS = [
  [0.2, -1, 9],
  [0.24, 1, 8],
  [0.33, 1, 11],
  [0.37, 1, 0],
  [0.47, -1, 8],
  [0.56, 1, 10],
  [0.63, -1, 9],
  [0.8, 1, 0],
  [0.88, -1, 9],
  [0.93, 1, 8],
] as const;

/** Units from where it comes out of the heart, as thin as the roots it has, until it is as wide as it gets. */
const THIN = 90;

/** Out of the heart, under the name and down the edge of the window. */
export function rootFromTheHeart({ width: w, height: h, heart, unit, edge, clear }: Room): Point[] {
  const bend = Math.min(heart.x - 40, Math.max(w * 0.42, clear + 14));
  /** From the heart, in units of the world. */
  const by = (x: number, y: number): Point => [heart.x + x * unit, heart.y + y * unit];
  return lineThrough([
    // Between the two who wait on that side of it: see `createPlayer`.
    by(-13, -3),
    by(-24, -14),
    by(-42, -27),
    by(-66, -46),
    [Math.max(edge.x + 60, bend), edge.y + 14],
    [Math.max(edge.x + 40, bend - w * 0.12), edge.y - 1],
    ...downTheEdge(edge, h),
  ]);
}
export const trunkFromTheHeart = (room: Room): Growth => trunkOf(room, rootFromTheHeart(room), THIN * room.unit);
export const downTheEdge = ({ x, y }: Spot, h: number): Point[] => [
  [x + 24, y - 1],
  [x + 7, y + 5],
  [x, y + 22],
  [x, h * 0.72],
  [x + 2, h + 8],
];
/** The big root, whole: it is as large as the window. `tip`: see `Root`. `under`: what it goes over. */
export function trunkOf(
  { width, height }: Pick<Room, 'width' | 'height'>,
  way: readonly Point[],
  tip = 0,
  under = new Growth(width, height),
): Growth {
  const line = way.map(([x, y], i): Point => [x + Math.sin(i * 0.09) * 0.9, y + Math.sin(i * 0.07) * 1.6]);
  const root = under.root({ line, wide: [6.4, 3.6], tones: BARK, tip });
  for (const [part, side, long] of SPROUTS) {
    const i = Math.floor(part * (line.length - 1)),
      [x, y] = line[i],
      [nx, ny] = line[Math.min(line.length - 1, i + 4)];
    const along = Math.atan2(ny - y, nx - x),
      span = [part, Math.min(1, part + 0.1)] as const;
    if (long === 0) root.flower(x, y, 5, { petals: 5, tones: PINK, heart: PINK[3], span });
    else root.leaf(x, y, along + side * 0.9, long, VINE, span);
  }
  return root;
}

/** What hangs from the root to the flower of one of the things, in a picture that starts at `edge.x`. */
function vineOf(edge: Spot, bud: Spot, i: number): { growth: Growth; at: Spot } {
  const at = { x: Math.floor(edge.x) - 2, y: Math.floor(bud.y) - 24 };
  const [x, y] = [bud.x - at.x, bud.y - at.y];
  const line = lineThrough([
    [3, y - 17 - (i % 2) * 2],
    [Math.min(10, x * 0.4), y - 6],
    [x * 0.8, y - 1],
    [x, y],
  ]);
  const growth = new Growth(x + 4, y + 8).root({ line, wide: [2.6, 1.4], tones: VINE });
  const [lx, ly] = line[Math.floor(line.length * 0.5)];
  return { growth: growth.leaf(lx, ly, i % 2 ? 1.9 : -0.6, 7, VINE, [0.5, 1]), at };
}

const FLOWER = 9.5,
  BUD = 4;
/** Seconds from what hangs of one thing to the next one. */
const NEXT = 0.09;

/** All that grows around the menu, and around the room. */
export class MenuRoots {
  private readonly box: HTMLElement;
  /** The big one. */
  trunk = trunkFromTheHeart;
  private flowers: Living[] = [];
  /** When it started to grow: see `growingFor`. */
  private since = 0;
  private grown: Living[] = [];
  private top: Node | null = null;
  /** Which time this is: what was still to be drawn of another is not drawn any more. */
  private turn = 0;

  constructor(box: HTMLElement) {
    this.box = box;
  }

  /** It goes back to the beast, and nothing of it is left. */
  leave(): void {
    this.turn++;
    withdraw(this.box, this.grown);
    this.flowers = this.grown = [];
  }

  /**
   * From nothing, or at once if it was already there and only the window has changed. Returns whether the name is read.
   * All but the name takes some frames to be there: `soon`, after calling it, comes when they are.
   */
  grow(room: Room, again: boolean): boolean {
    this.box.replaceChildren();
    this.flowers = [];
    this.grown = [];
    this.top = null;
    const turn = ++this.turn;
    if (!again) this.since = growingFor();
    const seconds = (first: number): number => (again ? 0.01 : first),
      // From when it started, and not from when each thing is drawn.
      wait = (first: number): number => (again ? 0 : this.left(first));
    const draws = (draw: () => void): void => {
      if (again) adorn(draw);
      else soon(() => turn === this.turn && adorn(draw));
    };
    draws(() => {
      const shade = document.createElement('canvas'),
        image = shadeOf(room, room.shade);
      Object.assign(shade, { width: image.width, height: image.height, className: 'grown' });
      shade.style.setProperty('--w', String(image.width));
      shade.style.setProperty('--h', String(image.height));
      shade.getContext('2d')!.putImageData(image, 0, 0);
      shade.classList.add('shade');
      if (!again) shade.classList.add('comes');
      this.box.insertBefore(shade, this.top);
    });
    draws(() => this.put(this.trunk(room), { x: 0, y: 0 }).turn(true, seconds(1.1), wait(0.1)));
    room.buds.forEach((bud, i) =>
      draws(() => {
        // What goes to one with another before it, in its row, would go over what that one says.
        if (!room.buds.some(({ x, y }) => x < bud.x && Math.abs(y - bud.y) < FLOWER)) {
          const { growth, at } = vineOf(room.edge, bud, i);
          this.put(growth, at).turn(true, seconds(0.45), wait(0.75 + i * NEXT));
        }
        this.put(flower(BUD, 4), corner(bud, BUD)).turn(true, seconds(0.2), wait(1.1 + i * NEXT));
        this.flowers.push(this.put(flower(FLOWER, 7), corner(bud, FLOWER)));
      }),
    );
    const isRead = adorn(() => this.name(room, seconds, wait)) ?? false;
    // What comes in the next frames goes under it.
    if (!again) this.top = this.box.firstChild;
    return isRead;
  }

  private name({ name: { x, y, high, wide, words } }: Room, seconds: Pace, wait: Pace): boolean {
    const wood = { tones: PALE, leaves: VINE, petals: PINK };
    const carved = words.map((word) => carve(word, wood, high, wide));
    if (carved.includes(null)) return false;
    carved.forEach((word, i) =>
      // The second one starts farther in, as a branch.
      this.put(word!, { x: x + i * high * 0.2, y: y + i * high * ROW }).turn(true, seconds(1.1), wait(0.35 + i * 0.25)),
    );
    return true;
  }

  /**
   * The flowers of those are open, and the rest are buds. None opens before its stalk is there. `each`: seconds from one
   * to the next, at least.
   */
  open(which: (i: number) => boolean, each = 0): void {
    this.flowers.forEach((one, i) => one.turn(which(i), 0.22, this.left(1.2 + i * Math.max(NEXT, each))));
  }

  /** What is left of those seconds since it started to grow. */
  private left(seconds: number): number {
    return Math.max(0, this.since + seconds - growingFor());
  }

  private put(growth: Growth, { x, y }: Spot): Living {
    const living = new Living(growth);
    living.el.style.translate = `calc(${Math.round(x)} * var(--px)) calc(${Math.round(y)} * var(--px))`;
    this.box.insertBefore(living.el, this.top);
    this.grown.push(living);
    return living;
  }
}
type Pace = (first: number) => number;

function flower(radius: number, petals: number): Growth {
  const side = 2 * Math.ceil(radius) + 3,
    at = (side - 1) / 2;
  return new Growth(side, side).flower(at, at, radius, { petals, tones: PINK, heart: RAMPS.straw[4] });
}
const corner = ({ x, y }: Spot, radius: number): Spot => ({
  x: x - Math.ceil(radius) - 1,
  y: y - Math.ceil(radius) - 1,
});
