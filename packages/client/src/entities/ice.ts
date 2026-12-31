import { RAMPS, colour } from '../art/palette.ts';
import { play } from '../render/clips.ts';
import type { Light } from '../render/lights.ts';
import type { Act } from './card.ts';
import type { ClipName } from '../art/atlas.ts';

// The ice that the White Hunger leaves on the farm.

const FLAKE = colour(RAMPS.snow[4]),
  DROP = colour(RAMPS.ice[3]);

export const ICE_LIGHT: Light = { radius: 26, color: 0x9fdcff, night: 0.45, halo: 0.1, up: 8 };
/** Over each plot: while it closes, what stays, and when somebody melts it. `Farm` draws them, because they are part of it. */
export const ICE = {
  grows: 'rime.grows',
  block: play('rime.block'),
  melts: 'rime.melts',
} as const satisfies { grows: ClipName; melts: ClipName; [part: string]: unknown };

/** What was growing there stops, and nobody can touch it. */
export const freezes: Act = {
  show: (fx, x, y) => fx.puff(x, y - 8, FLAKE, 5, 30, -20),
  clip: null,
  sound: 'hungerFreeze',
};
export const thaws: Act = {
  show: (fx, x, y) => fx.puff(x, y - 8, DROP, 6, 40, 60),
  clip: null,
  sound: 'hungerThaw',
};
/** The light of a lantern goes out, and it is lit again. */
export const lanternOut: Act = {
  show: (fx, x, y) => fx.puff(x, y - 14, FLAKE, 8, 40, -10),
  clip: null,
  sound: 'hungerFreeze',
};
export const lanternLit: Act = {
  show: (fx, x, y) => fx.puff(x, y - 14, colour(RAMPS.fire[2]), 8, 30, -40),
  clip: null,
  sound: 'chiliCharge',
};
