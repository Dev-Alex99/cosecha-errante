import { INK, RAMPS, type Ramp } from '../palette.ts';
import { shadow, type Halves } from '../parts.ts';
import { Sketch } from '../sketch.ts';
import { bust, type Bust } from './bust.ts';
import { PAPER } from './gown.ts';
import { Pen, dice, lit, stepOf, type P, type Stage } from './pen.ts';

// The Queen of the nest without her gown: what there was under it is thin, fast and has nothing to protect it.

const { tick: HIDE, locustWing: ROSE } = RAMPS;

export interface Freed extends Bust {
  /** Units that her hips are lower than when she stands. */
  low?: number;
  /** Units that they are to one side: her feet stay. */
  sway?: number;
  /** Of her run, in turns. Without it, all her feet are on the ground. */
  run?: number;
  /** How much light there is in her belly, from 0 to 1. */
  lit?: number;
  /** What is left of the gown around her feet: how wide it is, or nothing. */
  shell?: number;
  shift?: number;
}

/** Knee, high, and foot. */
const LEGS: Readonly<Record<'near' | 'far', readonly (readonly [knee: P, foot: P, half: 0 | 1])[]>> = {
  far: [
    [[-29, -70], [-49, -9], 1],
    [[30, -68], [47, -10], 0],
  ],
  near: [
    [[-37, -64], [-62, 1], 0],
    [[35, -60], [58, 0], 1],
    [[-17, -38], [-29, 7], 1],
    [[19, -37], [27, 7], 0],
  ],
};

function legs(pen: Pen, which: 'near' | 'far', hip: P, { low = 0, run }: Freed): void {
  const near = which === 'near',
    ramp: Ramp = near ? HIDE.slice(1, 5) : [INK, HIDE[0], HIDE[1]];
  for (const [knee, foot, half] of LEGS[which]) {
    const turn = run === undefined ? 0.25 : (run + half * 0.5) % 1;
    const air = turn < 0.5 ? 0 : Math.sin((turn - 0.5) * 2 * Math.PI);
    const ahead = 16 * (turn < 0.5 ? 1 - turn * 4 : -Math.cos((turn - 0.5) * 2 * Math.PI));
    const wide = 1 + low * 0.012;
    const down: P = [foot[0] * wide + ahead, foot[1] - air * 13];
    const bent: P = [knee[0] * wide + hip[0] * 0.5 + ahead * 0.6, knee[1] + low * 0.75 - air * 6];
    pen
      .tube([[hip[0] + knee[0] * 0.12, hip[1] + 2], bent], [3.4, 2.3], ramp, { edge: INK })
      .tube([bent, [bent[0] * 0.35 + down[0] * 0.65, bent[1] * 0.6 + down[1] * 0.4], down], [2.4, 1.7, 0.5], ramp, {
        edge: INK,
      })
      .ball(bent, 2.7, 2.6, near ? HIDE.slice(2) : HIDE.slice(0, 2));
  }
}

/** The lowest flounce, open like the shell of an egg: the side behind her, or the one in front. */
function shell(pen: Pen, far: boolean, wide: number): void {
  pen.paint([-80, -40, 80, 14], (x, y) => {
    const u = (x + 4) / wide;
    if (Math.abs(u) >= 1) return null;
    const bow = Math.sqrt(1 - u * u) * 9,
      base = far ? -4 - bow : -3 + bow;
    const tooth = Math.abs(((((u * 4.2 + (far ? 0.3 : 0)) % 1) + 1) % 1) - 0.5) * 2;
    // Low behind her, so that her legs are seen against the ground and not against what is left of it.
    const tall = (far ? 13 : 9) * (0.45 + tooth * 0.75) * (0.75 + dice(u * 4.2 + 9, 1) * 0.5);
    if (y > base || y < base - tall) return null;
    const row = Math.floor((base - y) / 3) % 2 ? 0.2 : 0;
    if (far) return PAPER[row > 0 ? 0 : 1];
    return stepOf(PAPER, lit(u, -0.2) + (y < base - tall + 1.6 ? 0.4 : 0) - row);
  });
}

/** Her belly, that nobody had seen: soft, with the light of what she carries between its rings. */
function belly(pen: Pen, light: Pen, hip: P, shine: number): void {
  const [x, y] = [hip[0] - 15, hip[1] + 7];
  pen.tube(
    [
      [hip[0] + 1, hip[1] + 1],
      [x, y - 6],
      [x - 15, y + 15],
    ],
    [6, 17, 3],
    HIDE,
    { edge: INK },
  );
  for (const [i, w] of [10, 13, 11, 6].entries()) {
    const [rx, ry] = [hip[0] - 5 - i * 5.6, hip[1] + 3 + i * 2.4];
    const ring: readonly P[] = [
      [rx - 1 + w * 0.35, ry - w],
      [rx - 6, ry],
      [rx - 4 - w * 0.2, ry + w],
    ];
    pen.tube(ring, [1.4, 1.4], [HIDE[0]]);
    if (shine > 0.1) light.tube(ring, [0.4 + shine, 0.4 + shine], [ROSE[i % 2 ? 1 : 2]]);
  }
  pen.ball(hip, 7, 6, HIDE, { edge: INK });
}

export function freed(stage: Stage, how: Freed = {}): Required<Halves> {
  const { low = 0, sway = 0, lit: shine = 0.6, shell: left = 0, shift = 0 } = how;
  const under = new Pen(stage),
    inside = new Pen(stage),
    body = new Pen(stage),
    light = new Pen(stage);
  const { k, width, height, feet } = stage;
  const blank = (): Sketch => new Sketch(width, height);
  const hip: P = [Math.round(sway * k) / k, Math.round((-54 + low) * k) / k];
  if (left > 0) shell(under, true, left);
  legs(under, 'far', hip, how);
  belly(under, inside, hip, shine);
  const before = under.on.pixels.slice();
  legs(under, 'near', hip, how);
  // What shines is not seen where her legs pass in front of it.
  inside.on.repaint((color, x, y) => (under.on.colorAt(y * width + x) === before[y * width + x] ? color : null));
  bust(body, light, [hip[0] + 2, hip[1] - 5], how);
  if (left > 0) shell(body, false, left);
  under.on.contour();
  const glow = blank().add(inside.on);
  glow.repaint((color, x, y) => (body.on.colorAt(y * width + x) ? null : color)).add(light.on);
  const at = (sketch: Sketch): Sketch => (shift === 0 ? sketch : blank().add(sketch, shift, 0));
  return {
    ground: at(shadow(blank(), feet.x, feet.y - 1, 44 * k, 11 * k)),
    legs: at(under.on),
    body: at(body.on),
    glow: at(glow),
  };
}
