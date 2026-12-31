import { SPOILS } from './config.ts';
import { clampToArena } from './movement.ts';

interface Point {
  x: number;
  y: number;
}

/** Where a unit of what a boss leaves falls. One slot after another goes from side to side, so that a few are spread too. */
export function spoilAt({ x, y }: Point, slot: number): Point {
  const turn = (((slot * 5) % SPOILS.slots) / (SPOILS.slots - 1)) * Math.PI;
  const at = { x: x - Math.cos(turn) * SPOILS.x, y: y + 8 + Math.sin(turn) * SPOILS.y };
  clampToArena(at, 8);
  return at;
}
