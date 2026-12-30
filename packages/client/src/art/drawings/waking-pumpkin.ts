import { gourd } from '../gourd.ts';
import { RAMPS } from '../palette.ts';
import { burst, flame } from '../parts.ts';
import { waker, X, Y } from '../waking.ts';
import { ripe } from './pumpkin.ts';

// The light it has inside no longer fits in it: it comes out in rays, through its face and through its top.

const { pumpkin: SKIN, fire: FIRE, corn: GRAIN } = RAMPS;
/** Its rays, in turns, and how long each one is. */
const RAYS = [
  [0.58, 1],
  [0.68, 0.75],
  [0.82, 0.75],
  [0.92, 1],
  [0.75, 1.15],
] as const;

export default waker({
  ripe,
  ramp: SKIN,
  wide: 13,
  tall: 18,
  breath({ glow }, force, turn) {
    const middle = Y - 9 - force * 6;
    RAYS.forEach(([angle, long], i) => {
      const swing = angle + Math.sin((turn + i * 0.2) * Math.PI * 2) * 0.018;
      const [cos, sin] = [Math.cos(swing * Math.PI * 2), Math.sin(swing * Math.PI * 2)];
      const from = 14 + (sin < -0.8 ? -1 : 0),
        to = from + force * 15 * long + 2;
      // Each one is a wedge: narrow in the skin and wide outside.
      const side = 0.6 + force * 2.2;
      glow.poly(
        [
          [X + cos * from - sin * 0.6, middle + sin * from + cos * 0.6],
          [X + cos * to - sin * side, middle + sin * to + cos * side],
          [X + cos * to + sin * side, middle + sin * to - cos * side],
          [X + cos * from + sin * 0.6, middle + sin * from - cos * 0.6],
        ],
        i % 2 ? GRAIN[3] : GRAIN[4],
      );
    });
    if (force > 0.5) flame(glow, X, middle - 9, 13, turn);
    if (force > 0)
      burst(glow, X, middle - 8, 0.15 + turn * 0.8, {
        angles: [0.62, 0.7, 0.79, 0.88],
        reach: 12 + force * 14,
        rise: 6,
        size: 1.4,
        ramp: FIRE.slice(1),
      });
  },
  face(body, x, y) {
    gourd(body, { x, y: y + 1, rx: 7, ry: 5.4, stem: 0 });
  },
});
