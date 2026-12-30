import { INK, RAMPS } from '../palette.ts';
import { waker, X, Y } from '../waking.ts';
import { ripe } from './corn.ts';

// It pops: its grains jump out of it, more and more of them.

const { corn: GRAIN, leaf: LEAF } = RAMPS;
/** Where each grain leaves from and where it goes, in pixels from its foot, and when. */
const JUMPS = [
  [-5, 18, -15, 0],
  [5, 14, 16, 0.35],
  [-3, 20, -8, 0.62],
  [4, 21, 11, 0.8],
  [-6, 12, -20, 0.5],
  [6, 17, 21, 0.15],
] as const;

export default waker({
  ripe,
  ramp: GRAIN,
  wide: 9,
  tall: 26,
  breath({ glow }, force, turn) {
    for (const [x, up, side, late] of JUMPS.slice(0, Math.round(force * JUMPS.length))) {
      const t = (turn + late) % 1;
      const [px, py] = [X + x + side * t, Y - up - 6 * force - Math.sin(t * Math.PI) * 15 + t * t * 14];
      glow
        .rect(px, py, 3, 3, GRAIN[3])
        .rect(px, py, 2, 1, GRAIN[4])
        .dot(px + 2, py + 2, GRAIN[2]);
    }
  },
  face(body, x, y) {
    body.ball(x, y - 0.5, 4.4, 6, GRAIN, { bias: 0.05 });
    for (const [dx, dy] of [
      [0, -5],
      [-2, -3],
      [2, -3],
      [0, 4],
    ])
      body.dot(x + dx, y + dy, GRAIN[1]);
    for (const side of [-1, 1])
      body.tube(
        [
          [x + side * 5.4, y - 2],
          [x + side * 4.6, y + 3.5],
          [x, y + 6],
        ],
        [0.5, 1.7, 1],
        LEAF.slice(1),
        { edge: INK },
      );
  },
});
