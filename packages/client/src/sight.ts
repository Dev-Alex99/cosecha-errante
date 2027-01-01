import { ENEMIES, type Snapshot } from '@ce/shared';

/** Where the screen is in the world: its top left corner, and how many CSS pixels a unit takes. */
export interface Sight {
  x: number;
  y: number;
  scale: number;
}

/** What is played with, where it is drawn. The player goes apart: only the client knows where they are. */
export interface Scenery {
  me: number;
  x: number;
  y: number;
  b: Pick<Snapshot, 'players' | 'enemies' | 'shots' | 'pickups' | 'plots'>;
}

/** A part of the world, in its units. */
export interface Area {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

// How much each thing takes around its place, in units. A little more than its drawing, so that nothing touches a letter.
const PLAYER = { half: 10, up: 24, down: 8 };
/** Of an enemy, in times its radius: they are drawn wider and taller than what can be hit. */
const ENEMY = { half: 1.8, up: 3, down: 8 };
/** How high a wasp goes. */
const FLIGHT = 15;

export const touches = (a: Area, x: number, y: number, half: number, up: number, down: number): boolean =>
  x + half > a.left && x - half < a.right && y + down > a.top && y - up < a.bottom;

/** Whether a player, fallen or not, is seen in that part of the world. */
export function hasPlayer(a: Area, { me, x, y, b }: Scenery): boolean {
  if (touches(a, x, y, PLAYER.half, PLAYER.up, PLAYER.down)) return true;
  for (const p of b.players) if (p.id !== me && touches(a, p.x, p.y, PLAYER.half, PLAYER.up, PLAYER.down)) return true;
  return false;
}
/** The same, or an enemy. */
export function hasSomeone(a: Area, scenery: Scenery): boolean {
  if (hasPlayer(a, scenery)) return true;
  const { b } = scenery;
  for (const e of b.enemies.values()) {
    const { radius, flies } = ENEMIES[e.kind];
    if (touches(a, e.x, e.y, radius * ENEMY.half, radius * ENEMY.up + (flies ? FLIGHT : 0), ENEMY.down)) return true;
  }
  return false;
}
