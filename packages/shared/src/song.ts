import { PLOTS, Stage, sec } from './config.ts';
import { GUESTS, type GuestId } from './content/index.ts';
import { Deed, type Player } from './entities.ts';
import { hypot } from './hypot.ts';
import type { World } from './world.ts';

/**
 * That of the singer. `after`: ticks without doing anything until it starts. `radius`: how far a plant hears it, which is a
 * whole bed from its middle. `verse`: ticks from one to the next, less than what a snapshot remembers of a deed.
 */
export const SONG = { after: sec(1), radius: 60, verse: sec(4) } as const;

/** Whether a plant in that plot hears it. The same for the server and for whoever only sees it. */
export function isSung(singers: readonly { x: number; y: number }[], plot: number): boolean {
  for (let i = 0; i < singers.length; i++)
    if (hypot(PLOTS[plot].x - singers[i].x, PLOTS[plot].y - singers[i].y) < SONG.radius) return true;
  return false;
}

/** Where somebody sings now. */
export function singersOf(w: Pick<World, 'players'>): Player['mover'][] {
  const singers: Player['mover'][] = [];
  for (const { deed, mover } of w.players.values()) if (deed === Deed.Sing) singers.push(mover);
  return singers;
}

const sings = (guest: GuestId): boolean => GUESTS[guest].sings === true;

/** They do something, or something happens to them. `tick`: from which one it is seen. */
export function hush(w: World, p: Player, tick = w.tick): void {
  p.still = 0;
  if (p.deed === Deed.Sing) w.begin(p, Deed.None, p.crop, tick);
}

/** One tick more without doing anything. With nothing planted around them there is nobody to sing to. */
export function stepSong(w: World, p: Player): void {
  if (!sings(p.guest) || ++p.still < SONG.after) return;
  const heard = w.plots.some(({ stage }, i) => stage >= Stage.Growing && isSung([p.mover], i));
  if (!heard) {
    hush(w, p);
    p.still = SONG.after - 1;
  } else if ((p.still - SONG.after) % SONG.verse === 0) w.begin(p, Deed.Sing);
}
