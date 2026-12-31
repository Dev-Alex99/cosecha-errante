export { startSound } from '../sound/start.ts';
export { StateSounds } from '../sound/states.ts';
export { showVolumes } from '../volumes.ts';
// What weighs the most of what those two use, so that the build says if it ever goes back to the start.
import '../sound/library.ts';
import '../sound/mixer.ts';
import '../sound/player.ts';
import '../sound/synth.ts';
import '../sound/voices.ts';
import '../sound/wood.ts';
