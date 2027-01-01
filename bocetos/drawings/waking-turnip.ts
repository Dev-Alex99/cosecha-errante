import { ROSE, crown, root } from '../taproot.ts';
import { waker } from '../waking.ts';
import { ripe } from './turnip.ts';

export default waker({
  ripe,
  ramp: ROSE,
  wide: 10,
  tall: 26,
  breath({ body }, force, turn) {
    void [body, force, turn];
  },
  face: (body, x, y) => {
    crown(body, x, y - 3, 0.35);
    root(body, { x, y, r: 5.4, long: 5 });
  },
});
