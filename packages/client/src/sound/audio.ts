import { Library, type RecordedSet } from './library.ts';
import { Player, type From } from './player.ts';
import type { Cue, Scene } from './sounds.ts';

export type { Cue } from './sounds.ts';

// The sound of the game, for whoever makes something happen. In the tests nobody starts it, and then nothing sounds.

let player: Player | null = null;

/** Once, when the page opens. */
export function startSound(set: RecordedSet | null): { library: Library; player: Player } {
  const library = new Library(set);
  player = new Player(library);
  // Once something has been drawn: what is seen comes first.
  requestAnimationFrame(() => setTimeout(() => void library.load(false), 0));
  return { library, player };
}

export const play = (cue: Cue, from: From = {}): void => player?.play(cue, from);
export const silence = (maker: number): void => player?.silence(maker);
/** While the game is stopped only the interface is heard. */
export const hush = (hushed: boolean): void => player?.hush(hushed);
export const listenFrom = (x: number, y: number): void => player?.listenFrom(x, y);
export const setScene = (scene: Scene): void => player?.setScene(scene);
