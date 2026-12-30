import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS } from '../palette.ts';
import { around, burst, cycle, film, star, wave, type Pose } from '../parts.ts';
import { SIZE, X, Y, blank } from '../plants.ts';
import type { Sketch } from '../sketch.ts';

// The wicker that whoever has patience weaves around what they water. It stands in front of the plant and behind it, and
// some sap tied in its knots is what tells it apart at night.

const { root: WOOD, straw: WICKER, leaf: SAP } = RAMPS;
/** As wide as the plot, so that the plant grows inside. */
const WIDE = 10.5,
  DEEP = 4.6,
  MIDDLE = Y - 1.5;
const STAKES = around(12, 0.04);
const TALL = 6.5;
/** How high each strand goes around. */
const STRANDS = [1.6, 4];
/** The knots with sap, by their stake: all of them are in front. */
const KNOTS = [1, 3, 5];

interface Woven {
  /** How much of it is out of the ground and how much of the way around the strands have gone, from 0 to 1. */
  risen?: number;
  round?: number;
  /** Pixels that what is inside pushes it to one side, and outwards. */
  lean?: number;
  push?: number;
}

const place = (turn: number, z: number, { lean = 0, push = 0 }: Woven): [x: number, y: number] => {
  const angle = turn * Math.PI * 2,
    // It opens upwards, like a basket.
    out = 1 + (z / TALL) * (0.1 + push * 0.1);
  return [X + Math.cos(angle) * WIDE * out + (lean * z) / TALL, MIDDLE + Math.sin(angle) * DEEP * out - z];
};

/** One half: the one in front of the plant or the one behind it. */
function half(front: boolean, how: Woven): Sketch {
  const { risen = 1, round = 1 } = how;
  const sketch = blank();
  const ours = (turn: number): boolean => Math.sin(turn * Math.PI * 2) >= 0 === front;
  STAKES.forEach((turn, i) => {
    if (ours(turn))
      sketch.tube([place(turn, 0, how), place(turn, TALL * risen + (i % 3) * 0.6, how)], [0.9], WOOD.slice(1));
  });
  const steps = 48;
  STRANDS.forEach((z, strand) => {
    for (let i = 0; i < steps * round; i++) {
      const turn = i / steps;
      if (!ours(turn)) continue;
      // Over one stake and under the next, and the other strand the other way round.
      const nearest = STAKES.findIndex((stake) => Math.abs(stake - turn) < 0.014);
      if (nearest >= 0 && (nearest + strand) % 2) continue;
      const [x, y] = place(turn, z * risen + Math.abs(wave(turn * 6)) * 0.5, how);
      sketch.dot(x, y, WICKER[3 - strand]).dot(x, y + 1, WICKER[1]);
    }
  });
  return sketch;
}

/** `shine`: how big the light of each knot is, from the left. */
function basket(how: Woven, shine: readonly number[]): Pose {
  const glow = blank();
  KNOTS.forEach((stake, i) => {
    const [x, y] = place(STAKES[stake], 3.4, how);
    if (shine[i] > 0) glow.rect(x - 0.5, y - 0.5, 2, 2, SAP[3]).dot(x - 0.5, y - 0.5, SAP[4]);
    if (shine[i] > 1) star(glow, x, y, shine[i] - 1, SAP[4]);
  });
  return { ground: half(false, how).contour(INK), body: half(true, how), glow };
}

/** The stakes come up, and the strand goes around them with a spark at its end. */
const weave = (risen: number, round: number): Pose => {
  const pose = basket({ risen, round }, [0, 0, 0]);
  if (round > 0 && round < 1) star(pose.glow!, ...place(round, 3, {}), 2, SIGNS.spark);
  return pose;
};

/** What was inside has gone: the stakes fall outwards, and the sap goes up. */
function open(t: number): Pose {
  const body = blank(),
    glow = blank();
  for (const [i, turn] of STAKES.entries()) {
    const angle = turn * Math.PI * 2,
      out = 1 + 0.75 * (1 - (1 - t) ** 2),
      long = 3 * (1 - t * 0.6);
    const [x, y] = [
      X + Math.cos(angle) * WIDE * out,
      MIDDLE + Math.sin(angle) * DEEP * out - Math.sin(t * Math.PI) * 7,
    ];
    const [dx, dy] = [Math.cos(i * 1.7 + t * 5) * long, Math.sin(i * 1.7 + t * 5) * long * 0.7];
    body.tube(
      [
        [x - dx, y - dy],
        [x + dx, y + dy],
      ],
      [0.9 - t * 0.3],
      i % 2 ? WICKER.slice(1, 4) : WOOD.slice(1),
    );
  }
  burst(glow, X, MIDDLE - 4, t, { angles: around(5, 0.07), reach: 11, rise: 6, size: 1.8, ramp: SAP.slice(2) });
  return { body, glow };
}

export default {
  pack: 'awakened',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    woven: film(
      [weave(0.35, 0), weave(1.15, 0.2), weave(1, 0.45), weave(1, 0.7), weave(1, 0.9), basket({}, [3, 3, 3])],
      { ticks: [2, 2, 2, 2, 2, 3] },
    ),
    /** The sap shines in one knot after another. */
    still: film([basket({}, [2, 1, 1]), basket({}, [1, 2, 1]), basket({}, [1, 1, 2]), basket({}, [1, 1, 1])], {
      ticks: [7, 7, 7, 12],
      loop: true,
    }),
    /** What is inside wants to come out, and it does not let it. */
    holds: film(
      cycle(4, (turn, frame) => basket({ lean: wave(turn + 0.12) * 1.8, push: frame % 2 ? 1.6 : 0.4 }, [2, 3, 2])),
      { ticks: 3, loop: true },
    ),
    opens: film([0.12, 0.4, 0.68, 0.94].map(open), { ticks: [2, 3, 3, 3] }),
  },
} satisfies EntityDrawing;
