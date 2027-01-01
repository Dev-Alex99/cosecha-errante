import { RAMPS } from '../palette.ts';
import { crown, root } from '../taproot.ts';
import { X, Y, waker } from '../waking.ts';
import { ripe } from './turnip.ts';

const { soil: SOIL } = RAMPS;

export default waker({
  ripe,
  pack: 'turnip',
  ramp: RAMPS.linen,
  wide: 10,
  tall: 26,
  /** It digs already: the soil goes round it in a ring, faster and higher. */
  breath({ body }, force, turn) {
    const many = 6 + Math.round(force * 5);
    for (let i = 0; i < many; i++) {
      const a = (turn / 2 + i / many) * Math.PI * 2,
        far = 13 + force * 9;
      const size = 1.3 + ((i * 7) % 3) * 0.5;
      body.ball(X + Math.cos(a) * far, Y - 4 - force * 9 + Math.sin(a) * far * 0.34, size, size * 0.8, SOIL.slice(1));
    }
  },
  face: (body, x, y) => {
    crown(body, x, y - 3, 0.35);
    root(body, { x, y, r: 5.4, long: 5 });
  },
});
