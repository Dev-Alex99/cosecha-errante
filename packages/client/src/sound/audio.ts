import type { Snapshot } from '@ce/shared';
import type { Ambience } from './airs.ts';
import { Library, type RecordedSet } from './library.ts';
import { occasionsOf } from './occasions.ts';
import { Player, type From } from './player.ts';
import type { Cue, Scene } from './sounds.ts';

export type { Cue } from './sounds.ts';

// The sound of the game, for whoever makes something happen. In the tests nobody starts it, and then nothing sounds.

let player: Player | null = null;
let library: Library | null = null;

/** Once, when the page opens. */
export function startSound(set: RecordedSet | null): { library: Library; player: Player } {
  const all = (library = new Library(set));
  player = new Player(all);
  // Once something has been drawn: what is seen comes first.
  requestAnimationFrame(() => setTimeout(() => void all.prepare(['menu']), 0));
  return { library: all, player };
}

/** Asks for the sounds that this moment of the game needs, or will need soon. */
export const prepare = (s: Snapshot): void => void library?.prepare(occasionsOf(s));
export const play = (cue: Cue, from: From = {}): void => player?.play(cue, from);
export const silence = (maker: number): void => player?.silence(maker);
/** While the game is stopped only the interface is heard. */
export const hush = (hushed: boolean): void => player?.hush(hushed);
export const listenFrom = (x: number, y: number): void => player?.listenFrom(x, y);
/** What is always heard where whoever plays is. */
export const surround = (air: Ambience | null): void => player?.surround(air);
export const setScene = (scene: Scene): void => player?.setScene(scene);
