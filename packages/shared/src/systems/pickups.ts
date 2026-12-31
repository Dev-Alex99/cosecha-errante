import { DT, PICKUP, SPOILS } from '../config.ts';
import type { CropKind } from '../content/index.ts';
import { Ev, type Pickup } from '../entities.ts';
import { hypot } from '../hypot.ts';
import { clampToArena } from '../movement.ts';
import type { World } from '../world.ts';
import { spoilAt } from '../spoils.ts';
import { walk } from './walk.ts';

export interface Spoils {
  x: number;
  y: number;
  units: number;
  age: number;
}

const NOBODY = { p: null, d: Infinity };

/** The nearest one it falls next to. With the ground full, however far it is: no crop is ever lost for lack of room. */
function heapFor(w: World, crop: CropKind, x: number, y: number): Pickup | null {
  let best: Pickup | null = null,
    bestD: number = w.pickups.length < PICKUP.most ? PICKUP.heap : Infinity;
  for (const pk of w.pickups) {
    const d = hypot(pk.x - x, pk.y - y);
    // One that has just been taken is still in the list.
    if (pk.crop !== crop || pk.lives.length === 0 || d >= bestD) continue;
    best = pk;
    bestD = d;
  }
  return best;
}

export function dropPickup(w: World, crop: CropKind, x: number, y: number): void {
  const a = w.random() * Math.PI * 2,
    r = 6 + w.random() * 14;
  const at = { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r };
  clampToArena(at, 8);
  lay(w, crop, at);
}

/** Right there. */
function lay(w: World, crop: CropKind, at: { x: number; y: number }): void {
  const heap = heapFor(w, crop, at.x, at.y);
  if (heap) heap.lives.push(PICKUP.life);
  else w.pickups.push({ id: w.newId(), crop, ...at, lives: [PICKUP.life] });
}

/** Nothing can be picked up until it has been seen to fall. */
export function stepSpoils(w: World): void {
  if (w.spoils.length === 0) return;
  for (const one of w.spoils) {
    one.age++;
    const { x, y, units, age } = one;
    if (age !== SPOILS.leaps && age !== SPOILS.lands) continue;
    for (let i = 0; i < units * w.seeds.length; i++) {
      const crop = w.seeds[i % w.seeds.length];
      if (age === SPOILS.leaps) w.emit(Ev.Spoils, x, y, crop, i % SPOILS.slots);
      else lay(w, crop, spoilAt(x, y, i % SPOILS.slots));
    }
  }
  w.spoils = w.spoils.filter(({ age }) => age < SPOILS.lands);
}

export function stepPickups(w: World): void {
  w.pickups = walk(w.pickups, (pk) => {
    const { lives } = pk,
      room = w.room();
    // With the store full it stays where it is, so that whoever runs through does not drag it along.
    const { p, d } = room > 0 ? w.nearestPlayer(pk.x, pk.y) : NOBODY;
    if (p && d < PICKUP.touch) {
      // Those that would be lost first.
      w.stock[pk.crop] += lives.splice(0, room).length;
      w.emit(Ev.Pickup, pk.x, pk.y, pk.crop);
    } else if (p && d < PICKUP.pull) {
      const v = (PICKUP.speed * DT) / d;
      pk.x += (p.mover.x - pk.x) * v;
      pk.y += (p.mover.y - pk.y) * v;
    }
    for (let i = 0; i < lives.length; i++) lives[i]--;
    while (lives[0] <= 0) lives.shift();
    return lives.length > 0;
  });
}
