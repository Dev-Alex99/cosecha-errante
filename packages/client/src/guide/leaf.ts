import { INK, RAMPS } from '../art/palette.ts';
import { Growth, dice } from '../growth/brush.ts';

// The leaf on which the beast writes what it says, with the sap along its edge, and the stalk that points at what it
// names. Those of the rest of the interface are cut from one picture: this one is grown for its words.

const { leaf, corn, locustWing, linen } = RAMPS;
/** Pixels of the leaf beyond its words: at each end, and over and under them. */
export const ENDS = 22,
  EDGES = 10;

/** As large as those words, in its pixels. It opens from its middle. */
export function leafAround(width: number, height: number): Growth {
  const [w, h] = [Math.round(width) + 2 * ENDS, Math.round(height) + 2 * EDGES];
  const picture = new Growth(w, h);
  /** Where its middle goes, which is not straight, and how far its edge is from it. Its tip is to the right. */
  const middle = (x: number): number => h / 2 + Math.sin((x / w) * 2 * Math.PI) * 1.3;
  const half = (x: number): number => {
    const t = (x + 0.5) / w;
    if (t <= 0 || t >= 1) return -1;
    const notch = ((x + 200) % 11) / 11;
    return (h / 2 - 3.5) * Math.sin(Math.PI * t ** 0.86) ** 0.34 + notch * 1.4 - 0.4;
  };
  const isIn = (x: number, y: number): boolean => Math.abs(y - middle(x)) <= half(x);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const at = (Math.abs(x - w / 2) / w) * 1.7;
      if (!isIn(x, y)) {
        if (isIn(x - 1, y) || isIn(x + 1, y) || isIn(x, y - 1) || isIn(x, y + 1)) picture.dot(x, y, INK, at);
        continue;
      }
      const above = y < middle(x),
        deep = half(x) - Math.abs(y - middle(x));
      const vein = Math.floor(x - Math.abs(y - middle(x)) * 0.8) % 19 === 0;
      let color: string = leaf[0];
      if (deep < 1) color = above ? corn[3] : corn[2];
      else if (deep < 2) color = above ? leaf[2] : leaf[1];
      else if (vein) color = leaf[1];
      picture.dot(x, y, color, at);
    }
  return picture;
}

/** One for each time that it takes: closed, and open once it has been done. Both stand on their stalk. */
export const budOf = (open: boolean): Growth => {
  const picture = new Growth(13, 15);
  picture.root({ line: [6, 7, 8, 9, 10, 11, 12, 13].map((y) => [6, y]), wide: [0.6, 0.6], tones: leaf.slice(1) });
  if (open) return picture.flower(6, 5.5, 5, { petals: 5, tones: corn.slice(1), heart: linen[4] });
  // Its petals are still inside, and only their tip is seen.
  picture.leaf(6, 9, -Math.PI / 2, 8, [locustWing[0], locustWing[1], locustWing[2], linen[4]]);
  picture.leaf(6, 11, -Math.PI / 2 - 0.55, 6, leaf.slice(1));
  return picture.leaf(6, 11, -Math.PI / 2 + 0.55, 6, leaf.slice(1));
};

/** The most that a stalk reaches, how far from its place it ends, and the side of its picture. In its pixels. */
export const REACH = 64;
const SHORT = 7;
const SIDE = 2 * REACH + 12,
  MIDDLE = SIDE / 2;
/** Of the light that goes along it: how much of it in a second, and how much is lit. */
const RUNS = 1.1,
  LIT = 0.16;

/** From the leaf to what it names. It is painted again each time, because both of them move. */
export class Stalk {
  readonly el = document.createElement('canvas');
  private readonly g: CanvasRenderingContext2D;

  constructor() {
    this.el.width = this.el.height = SIDE;
    this.el.className = 'grown stalk';
    this.el.style.setProperty('--w', String(SIDE));
    this.el.style.setProperty('--h', String(SIDE));
    this.g = this.el.getContext('2d')!;
  }

  /** To that point from its start, which is the middle of the picture. In its pixels. `out`: how much of it is. */
  draw(dx: number, dy: number, out: number, time: number): void {
    const { g } = this;
    g.clearRect(0, 0, SIDE, SIDE);
    const long = Math.hypot(dx, dy),
      // It stops before what it names, to leave it in sight.
      k = Math.max(0, Math.min(long - SHORT, REACH)) / Math.max(1, long);
    const [x, y] = [dx * k, dy * k];
    const steps = Math.ceil(long * k * out);
    if (steps < 2) return;
    // It comes out straight from the leaf, and bends towards its place.
    const upright = Math.abs(dy) > Math.abs(dx) * 0.4,
      bx = upright ? x * 0.1 : x * 0.65,
      by = upright ? y * 0.65 : y * 0.1;
    const light = (time * RUNS) % (1 + LIT);
    for (let pass = 0; pass < 3; pass++)
      for (let i = 0; i <= steps; i++) {
        const t = i / steps,
          part = t * out;
        const px = Math.round(MIDDLE + 2 * (1 - part) * part * bx + part * part * x),
          py = Math.round(MIDDLE + 2 * (1 - part) * part * by + part * part * y);
        // Thicker at the leaf, and a drop of sap at its tip.
        const r = i > steps - 3 ? 2 : t < 0.4 ? 2 : 1;
        const isLit = i > steps - 3 || (time > 0 && t < light && t > light - LIT);
        if (pass === 0) {
          g.fillStyle = INK;
          g.fillRect(px - r, py - r - 1, 2 * r + 1, 2 * r + 3);
          g.fillRect(px - r - 1, py - r, 2 * r + 3, 2 * r + 1);
        } else if (pass === 1) {
          g.fillStyle = isLit ? corn[2] : leaf[1];
          g.fillRect(px - r + 1, py - r, 2 * r - 1, 2 * r + 1);
          g.fillRect(px - r, py - r + 1, 2 * r + 1, 2 * r - 1);
        } else {
          g.fillStyle = isLit ? corn[4] : dice(i) > 0.8 ? leaf[3] : leaf[2];
          g.fillRect(px - 1, py - 1, r, r);
        }
      }
  }
}
