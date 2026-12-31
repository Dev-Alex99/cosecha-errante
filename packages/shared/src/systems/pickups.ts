import { DT, PICKUP } from '../config.ts';
import { Ev } from '../entities.ts';
import type { World } from '../world.ts';
import { walk } from './walk.ts';

const NOBODY = { p: null, d: Infinity };

export function stepPickups(w: World): void {
  w.pickups = walk(w.pickups, (pk) => {
    // With the store full it stays where it is, so that whoever runs through does not drag it along.
    const { p, d } = w.room() > 0 ? w.nearestPlayer(pk.x, pk.y) : NOBODY;
    if (p && d < PICKUP.touch) {
      w.stock[pk.crop]++;
      w.emit(Ev.Pickup, pk.x, pk.y, pk.crop);
      return false;
    }
    if (p && d < PICKUP.pull) {
      const v = (PICKUP.speed * DT) / d;
      pk.x += (p.mover.x - pk.x) * v;
      pk.y += (p.mover.y - pk.y) * v;
    }
    return --pk.life > 0;
  });
  // They all last the same: the first ones are also the next to expire.
  if (w.pickups.length > PICKUP.most) w.pickups.splice(0, w.pickups.length - PICKUP.most);
}
