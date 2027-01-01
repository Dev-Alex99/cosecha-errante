import { RAMPS } from '../palette.ts';
import { pod } from '../climber.ts';
import { waker } from '../waking.ts';
import { ripe } from './bean.ts';

export default waker({
  ripe,
  ramp: RAMPS.linen.slice(1),
  wide: 10,
  tall: 26,
  breath({ body }, force, turn) {
    void [body, force, turn];
  },
  face: (body, x, y) => void pod(body, x - 2, y - 6, 5, 13, 2),
});
