import { DT, PICKUP, SPOILS } from '../config.ts';
import type { CropKind } from '../content/index.ts';
import { Ev, type Pickup } from '../entities.ts';
import { hypot } from '../hypot.ts';
import { clampToArena } from '../movement.ts';
import type { Seeds } from '../seeds.ts';
import type { World } from '../world.ts';
import { spoilAt } from '../spoils.ts';
import { walk } from './walk.ts';

export interface Spoils {
  x: number;
  y: number;
  yields: number;
  /** Ticks until it is on the floor. */
  left: number;
}

/** One unit of them, where it falls. */
export interface Spoil {
  readonly crop: CropKind;
  readonly x: number;
  readonly y: number;
}

/** What is going to fall out of those remains, one slot after another. */
export const spoilsOf = (one: Pick<Spoils, 'x' | 'y' | 'yields'>, seeds: Seeds): Spoil[] =>
  Array.from({ length: one.yields }, () => seeds)
    .flat()
    .map((crop, slot) => ({ crop, ...spoilAt(one, slot) }));

const NOBODY = { p: null, d: Infinity };

/** The nearest one it falls next to. With the ground full, however far it is: no crop is ever lost for lack of room. */
function heapFor(w: World, crop: CropKind, x: number, y: number): Pickup | null {
  let best: Pickup | null = null,
    bestD: number = w.pickups.length < PICKUP.most ? PICKUP.heap : Infinity;
  for (const pk of w.pickups) {
    const d = hypot(pk.x - x, pk.y - y);
    // One that has just been taken is still in the list, and what runs out does not mix with what does not.
    if (pk.crop !== crop || pk.stays || pk.lives.length === 0 || d >= bestD) continue;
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
  const heap = heapFor(w, crop, at.x, at.y);
  if (heap) heap.lives.push(PICKUP.life);
  else w.pickups.push({ id: w.newId(), crop, ...at, lives: [PICKUP.life], stays: false });
}

/** On the floor, until the beast leaves the village. */
export function layDown(w: World, { crop, x, y }: Spoil): void {
  w.pickups.push({ id: w.newId(), crop, x, y, lives: [PICKUP.life], stays: true });
}

/** Nothing can be picked up until it has been seen to fall. */
export function stepSpoils(w: World): void {
  w.spoils = walk(w.spoils, (one) => {
    const left = --one.left;
    if (left === SPOILS.flies)
      for (const [slot, { crop }] of spoilsOf(one, w.seeds).entries()) w.emit(Ev.Spoils, one.x, one.y, crop, slot);
    if (!left) for (const spoil of spoilsOf(one, w.seeds)) layDown(w, spoil);
    return left > 0;
  });
}

export function stepPickups(w: World): void {
  let room = w.room();
  w.pickups = walk(w.pickups, (pk) => {
    const { lives } = pk;
    // With the store full it stays where it is, so that whoever runs through does not drag it along.
    const { p, d } = room > 0 ? w.nearestPlayer(pk.x, pk.y) : NOBODY;
    if (p && d < PICKUP.touch) {
      // Those that would be lost first.
      w.stock[pk.crop] += lives.splice(0, room).length;
      room = w.room();
      w.emit(Ev.Pickup, pk.x, pk.y, pk.crop);
    } else if (p && d < PICKUP.pull) {
      const v = (PICKUP.speed * DT) / d;
      pk.x += (p.mover.x - pk.x) * v;
      pk.y += (p.mover.y - pk.y) * v;
    }
    if (!pk.stays) for (let i = 0; i < lives.length; i++) lives[i]--;
    while (lives[0] <= 0) lives.shift();
    return lives.length > 0;
  });
}
