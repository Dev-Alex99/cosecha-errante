import type { ClipDrawing } from './drawing.ts';
import { RAMPS, SIGNS } from './palette.ts';
import { around, burst, film, flame, star, type Pose } from './parts.ts';
import { Sketch } from './sketch.ts';

// What a pumpkin does where it lands. It gets to where it hurts, so there is one for each reach.

const { fire: FIRE, pumpkin: SKIN, linen: LINEN } = RAMPS;

/** In a square of `side`, from its middle. */
export function blast(side: number, REACH: number): ClipDrawing {
  const MIDDLE = side / 2;
  const blank = (): Sketch => new Sketch(side, side);
  /** The usual one is drawn for 48 pixels. */
  const k = REACH / 48;

  /** Balls of fire around the middle: they open, thin out and leave smoke. */
  function fire(t: number, size: number, step: number): Sketch {
    const glow = blank();
    for (const [count, far, from] of [
      [11, 0.86, 0],
      [7, 0.5, 0.06],
    ] as const)
      for (const [i, turn] of around(count, from).entries()) {
        const r = size * [1, 0.8, 0.92][i % 3],
          away = Math.min(REACH - r, REACH * far * t);
        const [x, y] = [MIDDLE + Math.cos(turn * Math.PI * 2) * away, MIDDLE + Math.sin(turn * Math.PI * 2) * away];
        glow.ball(x, y, r, r, FIRE.slice(step, step + 3), { bias: 0.1 });
      }
    return glow;
  }
  /** What it leaves burning, with its feet on the ground, the nearest ones in front. */
  function tongues(tall: number): Sketch {
    const glow = blank();
    const feet = [
      ...around(9, 0.03).map((turn) => [turn, 0.8] as const),
      ...around(4, 0.1).map((turn) => [turn, 0.4] as const),
    ]
      .map(
        ([turn, far]) =>
          [Math.cos(turn * Math.PI * 2) * REACH * far, Math.sin(turn * Math.PI * 2) * REACH * far] as const,
      )
      .sort((a, b) => a[1] - b[1]);
    for (const [i, [x, y]] of feet.entries())
      flame(glow, MIDDLE + x, MIDDLE + y + 5, tall * [1, 0.7, 0.85][i % 3], i * 0.3);
    return glow;
  }
  const shards = (t: number, size: number): Sketch =>
    burst(blank(), MIDDLE, MIDDLE - 4, t, {
      angles: around(13, 0.02),
      reach: REACH,
      flat: 0.95,
      rise: 6,
      fall: 6,
      size,
      ramp: SKIN,
    });
  const smoke = (t: number, size: number): Sketch =>
    burst(blank(), MIDDLE, MIDDLE, t, {
      angles: around(12, 0.05),
      reach: REACH - 4,
      flat: 1,
      rise: 8,
      size,
      ramp: LINEN.slice(0, 3),
    });

  const poses: Pose[] = [
    {
      glow: star(
        star(
          blank().ball(MIDDLE, MIDDLE, 25 * k, 25 * k, [SIGNS.flash]),
          MIDDLE,
          MIDDLE,
          Math.round(46 * k),
          SIGNS.flash,
          7,
        ),
        MIDDLE,
        MIDDLE,
        30,
        SIGNS.spark,
        10,
      ),
    },
    { glow: fire(0.75, 15, 1).ball(MIDDLE, MIDDLE, 17, 17, [SIGNS.flash]) },
    { body: smoke(0.3, 11).add(shards(0.45, 5)), glow: tongues(24) },
    { body: smoke(0.55, 9.5).add(shards(0.7, 4.4)), glow: tongues(13) },
    { body: smoke(0.8, 7).add(shards(0.88, 4)) },
    { body: smoke(0.97, 4.4) },
  ];

  return film(poses, { ticks: [1, 1.5, 2, 2, 3, 3], outline: false });
}
