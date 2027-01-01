import { BIOMES, isLastStretch, type BiomeId, type Snapshot } from '@ce/shared';
import type { Ambience } from './airs.ts';
import type { Library } from './library.ts';
import { occasionsOf, overOf } from './occasions.ts';
import type { From, Player } from './player.ts';
import type { Cue, Scene } from './sounds.ts';

export type { Cue } from './sounds.ts';

// The sound of the game, for whoever makes something happen. Until its part arrives, and in the tests, nothing sounds.

let player: Player | null = null;
let library: Library | null = null;
/** After one of them the browser lets the page sound. */
export const GESTURES = ['pointerdown', 'pointerup', 'click', 'keydown'] as const;
let gesture = false;
/** From when the page opens: whoever plays may be faster than the sound. */
export function awaitGesture(): void {
  for (const one of GESTURES) addEventListener(one, () => (gesture = true), { capture: true, once: true });
}
/** What the page has asked for, which may be before there is any sound. */
let muted = false,
  hushed = false;

/** From now on it sounds. */
export function hear(all: Library, by: Player): void {
  library = all;
  player = by;
  if (muted) by.toggleMute();
  by.hush(hushed);
  if (gesture) by.wake();
}

/** There has been a gesture that whoever listens to them all may not have seen. It has to be said while it happens. */
export function wake(): void {
  gesture = true;
  player?.wake();
}

/** Asks for the sounds that this moment of the game needs, or will need soon, and lets go those that are over. */
export function prepare(s: Snapshot, trip: { here: BiomeId; stretch: number }): void {
  const where = [s, BIOMES[trip.here].boss, isLastStretch(trip)] as const;
  void library?.prepare(occasionsOf(...where), overOf(...where));
}
/** What is not heard while something else is told over the game. */
let left: Cue | null = null;
export const leaveOut = (cue: Cue | null): void => void (left = cue);
export function play(cue: Cue, from: From = {}): void {
  if (cue !== left) player?.play(cue, from);
}
export const silence = (maker: number): void => player?.silence(maker);
/** While the game is stopped only the interface is heard. */
export function hush(on: boolean): void {
  hushed = on;
  player?.hush(on);
}
/** Returns whether it is now off. */
export function toggleMute(): boolean {
  muted = !muted;
  player?.toggleMute();
  return muted;
}
export const isMuted = (): boolean => muted;
export const listenFrom = (x: number, y: number): void => player?.listenFrom(x, y);
/** What is always heard where whoever plays is. */
export const surround = (air: Ambience | null): void => player?.surround(air);
export const setScene = (scene: Scene): void => player?.setScene(scene);
