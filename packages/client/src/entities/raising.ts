import { RAMPS, colour } from '../art/palette.ts';
import type { Fx } from '../render/fx.ts';
import type { Cue } from '../sound/audio.ts';

// What is seen and heard while the people of the village rebuild something.

/**
 * How its pieces fall into place, in seconds and pixels. With all that a level needs but the last thing, `most` of them are
 * already there, and the rest come down in the `finale`, which lasts what its sound does.
 */
export const FALLS = { seconds: 0.24, height: 34, every: 0.11, most: 0.7, finale: 1.6 } as const;
/** What the relic counts for, next to a unit of a crop. */
export const RELIC_WEIGHS = 3;
/** Seconds that they go on working since the last thing they were given. */
export const WORKS_FOR = 9;

export interface RaisedCard {
  /** Which of its pieces change with each level: see `PIECE`. */
  maps: readonly (readonly string[])[];
  /** Of each piece that gets to its place. In the finale they are all in the sound of the event. */
  sound: Cue;
  /** `ends`: in the finale. */
  lands: (fx: Fx, x: number, y: number, ends: boolean) => void;
  /** The last one has. */
  done: (fx: Fx, x: number, y: number) => void;
}

const [SAWDUST, DUST] = [colour(RAMPS.straw[3]), colour(RAMPS.soil[4])];
const GOLD = [colour(RAMPS.straw[3]), colour(RAMPS.straw[4]), colour(RAMPS.fire[2])] as const;

export const inWood = {
  sound: 'plank',
  lands(fx, x, y, ends) {
    fx.puff(x, y - 2, ends ? DUST : SAWDUST, 2, 26, -10);
    if (ends) fx.jolt(0.8);
  },
  done(fx, x, y) {
    fx.jolt(2.5);
    for (const dx of [-32, -12, 12, 32]) fx.puff(x + dx, y - 6, DUST, 9, 46, -26);
    for (const tint of GOLD) fx.puff(x, y - 56, tint, 12, 100, 60);
    fx.flash(x, y, { radius: 130, color: 0xffe2a6, night: 1, halo: 0.5, up: 20, seconds: 0.9 });
  },
} as const satisfies Omit<RaisedCard, 'maps'>;
