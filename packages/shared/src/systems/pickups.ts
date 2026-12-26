import { DT } from '../config.ts';
import { Ev } from '../entities.ts';
import type { World } from '../world.ts';
import { walk } from './walk.ts';

export function stepPickups(w: World): void {
  w.pickups = walk(w.pickups, (pk) => {
    const { p, d } = w.nearestPlayer(pk.x, pk.y);
    if (p && d < 10) {
      w.stock[pk.crop]++;
      w.emit(Ev.Pickup, pk.x, pk.y, pk.crop);
      return false;
    }
    if (p && d < 48) {
      const v = (170 * DT) / d;
      pk.x += (p.mover.x - pk.x) * v;
      pk.y += (p.mover.y - pk.y) * v;
    }
    return --pk.life > 0;
  });
}
