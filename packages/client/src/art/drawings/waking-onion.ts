import { RAMPS } from '../palette.ts';
import { bulb, tear } from '../bulb.ts';
import { X, Y, waker } from '../waking.ts';
import { ripe } from './onion.ts';

export default waker({
  ripe,
  pack: 'onion',
  ramp: RAMPS.linen,
  wide: 10,
  tall: 26,
  breath({ body }, force, turn) {
    for (let i = 0; i < 4 + force * 4; i++) {
      const t = (turn + i * 0.29) % 1,
        side = i % 2 ? 1 : -1;
      tear(
        body,
        X + side * (7 + t * (10 + force * 16)),
        Y - 20 - Math.sin(t * Math.PI) * (8 + force * 14) + t * 18,
        1.8 - t,
      );
    }
  },
  face: (body, x, y) => void bulb(body, { x, y: y + 1, r: 5.4, neck: 10 }),
});
