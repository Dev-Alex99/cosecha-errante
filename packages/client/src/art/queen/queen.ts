import { INK, RAMPS } from '../palette.ts';
import { around, burst, shadow, type Halves, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';
import { bust, type Bust } from './bust.ts';
import { freed as freedOn, type Freed } from './freed.ts';
import { gown, scrap, waistOf, type Gown } from './gown.ts';
import { Pen, plus, turned, type P, type Stage } from './pen.ts';

// The Queen of the nest, whole: her gown under her, which is what weighs, and the rest of her over it. They go in two
// layers, so that several frames share the same gown and it is packed once.

/** The one of the forest. */
export const STAGE: Stage = { width: 236, height: 204, feet: { x: 114, y: 150 }, k: 0.88 };
/** The one that comes back, bigger, from where the other one fled. */
export const LAST_STAGE: Stage = { width: 330, height: 288, feet: { x: 158, y: 212 }, k: 1.24 };
const { soil: SOIL } = RAMPS;

export interface Queenly extends Gown, Bust {
  /** Pixels that all of her is to one side of her place, and over it. */
  shift?: number;
  over?: number;
}

/** How her gown is in several clips: each way of being is packed once. */
export const DIP = { flat: 0.3 } satisfies Gown;
export const LOW = { flat: 0.9 } satisfies Gown;
export const FULL = { full: 1, lit: 1 } satisfies Gown;
export const HIT = { sway: -7, swing: 3 } satisfies Gown;

/** Everything in the same layer, for what happens to her when she is no longer in two. */
export const joined = ({ ground, legs, body, glow }: Halves): Pose => {
  const { width, height } = body!;
  return {
    ground,
    body: [legs, body, glow].reduce<Sketch>((all, one) => (one ? all.add(one) : all), new Sketch(width, height)),
  };
};

/** All that is needed to draw one of them: of that size, and with her horn `broken` or not. */
export function tailor(stage: Stage, broken = false) {
  const { width, height, k } = stage,
    { x: X, y: Y } = stage.feet;
  /** What is counted in pixels was drawn for the one of the forest. */
  const size = k / STAGE.k;
  const blank = (): Sketch => new Sketch(width, height);
  /** Moves a whole layer: what is the same in another place is packed only once. */
  const moved = (sketch: Sketch, dx: number, dy: number): Sketch =>
    dx === 0 && dy === 0 ? sketch : blank().add(sketch, Math.round(dx * size), Math.round(dy * size));

  /** Those that repeat are drawn once. */
  const gowns = new Map<string, ReturnType<typeof gown>>();
  function dressed({ flat, full, sway, swing, step, lit, cracks, fresh, fed, looks }: Gown): ReturnType<typeof gown> {
    const how = { flat, full, sway, swing, step, lit, cracks, fresh, fed, looks },
      key = JSON.stringify(how);
    const known = gowns.get(key) ?? gown(stage, how);
    gowns.set(key, known);
    return known;
  }

  function queen(how: Queenly = {}): Required<Halves> {
    const { shift = 0, over = 0, flat = 0, full = 0 } = how;
    const { gown: under, light: inside } = dressed(how);
    const body = new Pen(stage),
      light = new Pen(stage);
    // On a whole pixel, for the same reason.
    const [wx, wy] = waistOf(how);
    bust(body, light, [Math.round(wx * k) / k, Math.round(wy * k) / k], { broken, ...how });
    const glow = blank().add(inside.on);
    // What she carries in front of the mouths covers them.
    glow.repaint((color, x, y) => (body.on.colorAt(y * width + x) ? null : color)).add(light.on);
    const wide = 50 + flat * 6 + full * 3 - Math.min(14, over * 0.3);
    return {
      ground: moved(shadow(blank(), X, Y - 1, wide * k, 13 * k), shift, 0),
      legs: moved(under.on, shift, -over),
      body: moved(body.on, shift, -over),
      glow: moved(glow, shift, -over),
    };
  }

  /** The hole she comes out of: how open it is, from 0 to 1. */
  function hole(open: number): Sketch {
    const on = blank();
    if (open <= 0) return on;
    for (const [i, turn] of around(22, 0.01).entries()) {
      const [dx, dy] = [Math.cos(turn * Math.PI * 2), Math.sin(turn * Math.PI * 2)];
      const r = [4.4, 3, 3.8, 2.6][i % 4] * (0.5 + open * 0.5) * size;
      on.ball(X + dx * 47 * size * open, Y + 2 + dy * 13 * size * open, r, r * 0.8, SOIL.slice(0, 4), { edge: INK });
    }
    return on
      .ball(X, Y + 2, 45 * size * open, 12 * size * open, [INK])
      .ball(X, Y + 3.5, 43 * size * open, 9.5 * size * open, [SOIL[0]]);
  }

  /** Clods that jump out of the ground around her, at a moment from 0 to 1. */
  const clods = (on: Sketch, t: number, reach: number, thick = 3.4): Sketch =>
    burst(on, X, Y - 2, t, {
      angles: [0.5, 0.56, 0.63, 0.7, 0.78, 0.85, 0.91, 0.97, 1.02, 0.47],
      reach: reach * size,
      flat: 0.62,
      fall: 26 * size,
      rise: 14 * size,
      size: thick * size,
      ramp: SOIL.slice(1),
    });

  /** Pieces of her gown that fly off from that point, at a moment from 0 to 1. They are paper: flat, torn and turning. */
  function scraps(on: Sketch, [x, y]: P, t: number, reach: number, thick: number, from = 0, colorOf = scrap): Sketch {
    const out = 1 - (1 - t) ** 2;
    around(15, 0.02 + from).forEach((angle, i) => {
      const far = reach * size * out * [1, 0.7, 0.88, 0.58][i % 4],
        r = thick * size * (1 - t * 0.6) * [1, 0.65, 0.85][i % 3];
      const at: P = [
        X + x * size + Math.cos(angle * Math.PI * 2) * far,
        Y +
          y * size +
          Math.sin(angle * Math.PI * 2) * far * 0.8 -
          10 * size * Math.sin(t * Math.PI) +
          34 * size * t * t,
      ];
      if (at[0] < 12 || at[0] > width - 12 || at[1] < 12 || at[1] > height - 12) return;
      const spin = t * 5 * (i % 2 ? 1 : -1) + i,
        thin = 0.35 + 0.4 * Math.abs(Math.cos(spin * 1.7));
      const corner = (dx: number, dy: number): P => plus(at, turned([dx * r, dy * r * thin], spin));
      on.poly(
        [corner(-1.2, -0.7), corner(0.3, -1), corner(1.3, -0.3), corner(0.7, 0.9), corner(-0.9, 0.8)],
        colorOf(i),
      );
      on.poly([corner(-1.2, -0.7), corner(0.3, -1), corner(1.3, -0.3)], colorOf(i + 1));
    });
    return on;
  }

  /** Already that many pixels under her place: nothing of her is seen in front of the hole. */
  function lowered({ legs, body, glow }: Required<Halves>, depth: number, open: number): Required<Halves> {
    const cut = (sketch: Sketch): Sketch =>
      blank()
        .add(sketch, 0, Math.round(depth * size))
        .repaint((color, x, y) => {
          const u = (x - X) / (46 * size * open);
          const front = Math.abs(u) < 1 && y > Y + 1 + 11 * size * open * Math.sqrt(1 - u * u);
          return y > Y + 9 * size || front ? null : color;
        });
    return { ground: hole(open), legs: cut(legs), body: cut(body), glow: cut(glow) };
  }

  /** On her way in or out of the ground, with her blades on the edge, at both sides. */
  function sunk(depth: number, open: number, how: Queenly = {}): Required<Halves> {
    const lifted = (at: P | null | undefined): P | null => (at ? [at[0], at[1] - (depth * size) / k] : null);
    const { nailed } = how;
    return lowered(queen({ ...how, nailed: nailed && [lifted(nailed[0]), lifted(nailed[1])] }), depth, open);
  }

  const freed = ({ shift = 0, ...how }: Freed = {}): Required<Halves> =>
    freedOn(stage, { broken, shift: Math.round(shift * size), ...how });

  return { stage, size, blank, queen, freed, hole, clods, scraps, sunk, lowered };
}
export type Tailored = ReturnType<typeof tailor>;
