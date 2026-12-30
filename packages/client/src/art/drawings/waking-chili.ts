import { INK, RAMPS } from '../palette.ts';
import { flame } from '../parts.ts';
import { waker, X, Y } from '../waking.ts';
import { ripe } from './chili.ts';

// It catches fire: a flame on each of its tips.

const { chili: HOT, leaf: LEAF, fire: FIRE } = RAMPS;
/** Where its tips are, from its foot, and how big the fire of each one is. */
const TIPS = [
  [1, 24, 1],
  [-8, 20, 0.8],
  [9, 21, 0.85],
  [-15, 15, 0.7],
  [16, 15, 0.7],
] as const;

export default waker({
  ripe,
  ramp: HOT,
  wide: 11,
  tall: 24,
  breath({ glow }, force, turn) {
    TIPS.slice(0, Math.round(1 + force * 4)).forEach(([x, up, size], i) => {
      const high = (5 + force * 11) * size * (1 + Math.sin((turn + i * 0.37) * Math.PI * 2) * 0.16);
      flame(glow, X + x, Y - up - force * 6, high, turn + i * 0.29);
      const t = (turn + i * 0.23) % 1;
      if (force > 0.2) glow.rect(X + x + (i % 2 ? 3 : -3) * t, Y - up - 10 - t * 16 * force, 1, 1, FIRE[2]);
    });
  },
  face(body, x, y) {
    body.tube(
      [
        [x - 0.5, y - 3],
        [x, y + 3],
        [x + 4.5, y + 6.5],
      ],
      [4.8, 4, 0.6],
      HOT,
      { bias: 0.05 },
    );
    body.ball(x - 0.5, y - 5, 4.8, 1.8, LEAF.slice(1), { edge: INK }).rect(x - 1, y - 8, 2, 3, LEAF[1]);
  },
});
