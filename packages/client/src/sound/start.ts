import { hear } from './audio.ts';
import { Library } from './library.ts';
import { Mixer } from './mixer.ts';
import { Player } from './player.ts';
import { recorded } from './set.ts';

/** Once, when the sound arrives. */
export function startSound() {
  const library = new Library(recorded);
  const player = new Player(library);
  hear(library, player);
  void library.prepare(['menu']);
  // The last two, for the tools.
  return { library, player, Library, Mixer };
}
