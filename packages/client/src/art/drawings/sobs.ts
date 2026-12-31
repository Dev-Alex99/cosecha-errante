import { tear } from '../bulb.ts';
import type { EntityDrawing } from '../drawing.ts';
import { RAMPS } from '../palette.ts';
import { film, wave, type Pose } from '../parts.ts';
import { dice } from '../rock.ts';
import { Sketch } from '../sketch.ts';

// What the beast cries when it eats an onion. What its head does meanwhile is `crying-beast.eats`: the ticks of both go together.

const SIZE = { width: 150, height: 120 };
/** Its eye, and where it is fed from there. */
const EYE = { x: 62, y: 44 },
  MOUTH = { x: EYE.x - 94, y: EYE.y - 3 };
const { stream: WATER, ice: ICE } = RAMPS;
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

/**
 * `force`: how hard it cries, from 0 to 1. `dx` and `dy`: where its head has gone. A river runs down its cheek, and two
 * fountains come out of the corners of its eye.
 */
function sob(force: number, turn: number, dx: number, dy: number): Pose {
  const glow = blank();
  const [x, y] = [EYE.x + dx, EYE.y + dy];
  if (force > 0)
    for (const side of [-1, 1]) {
      const long = 14 + force * 26,
        wide = 1.4 + force * 1.8;
      glow.tube(
        [
          [x + side * 8, y + 6],
          [x + side * 11 + wave(turn) * 1.2, y + 6 + long * 0.5],
          [x + side * 9 - wave(turn) * 1.2, y + 6 + long],
        ],
        [wide * 0.7, wide, wide * 0.6],
        WATER.slice(1),
        { edge: ICE[0] },
      );
      for (let i = 0; i < Math.round(2 + force * 5); i++) {
        const t = (turn + dice(i, side + 40)) % 1;
        const [far, high] = [18 + dice(i, side + 50) * 34, 12 + dice(i, side + 60) * 22];
        tear(
          glow,
          x + side * (9 + t * far * force),
          y - 2 - Math.sin(t * Math.PI) * high * force + t * t * 46,
          2.6 - t * 1.2,
        );
      }
    }
  return { glow };
}

/** What still runs down its cheek after the meal, one drop after another. */
function drip(turn: number): Pose {
  const glow = blank();
  for (const [i, side] of [-1, 1, 1].entries()) {
    const t = (turn + i / 3) % 1;
    // It swells at the corner of its eye before it lets go.
    const falls = Math.max(0, t - 0.25) / 0.75;
    tear(glow, EYE.x + side * 9 + falls * side * 3, EYE.y + 8 + falls * falls * 44, t < 0.25 ? 1 + t * 8 : 3 - falls);
  }
  return { glow };
}

export default {
  pack: 'onion',
  size: SIZE,
  feet: MOUTH,
  clips: {
    /** Nothing until it notices, one tear, and then all of them. */
    fall: film(
      [
        sob(0, 0, 0, 0),
        sob(0.12, 0.3, 2, 0),
        sob(0.3, 0.6, 0, 3),
        sob(0.85, 0.1, -4, -8),
        sob(1, 0.35, -3, -10),
        sob(1, 0.6, -3, -10),
        sob(0.9, 0.85, -4, -7),
        sob(0.45, 0.1, 3, 5),
        sob(1, 0.35, -4, -9),
        sob(1, 0.6, -4, -9),
        sob(0.8, 0.85, -3, -7),
        sob(0.3, 0.2, 4, 7),
        sob(0.1, 0.6, 0, -1),
      ],
      { ticks: [22, 7, 5, 5, 4, 3, 4, 4, 4, 3, 5, 6, 6], outline: false },
    ),
    /** While it goes on crying, half as hungry. */
    drips: film(
      Array.from({ length: 9 }, (_, i) => drip(i / 9)),
      { ticks: Array(9).fill(3), outline: false, loop: true },
    ),
  },
} satisfies EntityDrawing;
