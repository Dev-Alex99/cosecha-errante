import type { ClipName } from '../art/atlas.ts';
import { play } from '../render/clips.ts';
import type { Light } from '../render/lights.ts';

// How a day ends and how a night does. Only `render/twilight.ts` uses it, and it arrives with it.

/** The line between the day and the night goes over the shell from the head to the tail: where it starts and ends. */
export const LINE = { from: 380, to: -640 } as const;
/** The sun: behind the beast when it goes down and ahead of it when it comes up. */
export const SUN = { x: 480, y: 10 } as const;

export const DUSK = {
  /** Seconds before the night in which the light turns to gold and the shadows grow. */
  evening: 9,
  /** Seconds that they take to go if the beast gets to its pass then. */
  leaves: 0.5,
  /** Seconds that the line takes. Any slower, it hides somebody from whoever does not tell blue from green (`pnpm luz`). */
  crosses: 1.5,
  /**
   * How the last light goes out while the night gets to the tail: from how much, and how much less when it is there. In full
   * until the end, nobody would see who comes over a bright floor.
   */
  fades: { from: 1.1, any: 0.9, bright: 1.5 },
  light: { radius: 0, color: 0xffcca0, night: 0.95, halo: 0, up: 0 },
  /** How many times longer than who stands there the shadows get. */
  shadow: 4.2,
} as const satisfies { light: Light; [part: string]: unknown };

export const DAWN = {
  /** Seconds that the night goes on, so that the light has something to push away. */
  holds: 0.7,
  /** As long as the one of the night, and for the same reason. */
  crosses: 1.5,
  /** Without a halo, which over the floor hides enemies from whoever does not tell blue from green (`pnpm luz`). */
  light: { radius: 0, color: 0xffe2b0, night: 1, halo: 0, up: 0 },
  /** Seconds that the shadows take to be as short as always, and how long they start. */
  shadows: 5,
  shadow: 3,
} as const satisfies { light: Light; [part: string]: unknown };

/**
 * What the light of the dawn opens as it goes by, whatever the beast has eaten: they let their seeds go and are gone. The
 * flowers of a content beast are others. `every`: one out of so many of the places where those are, and that far from it.
 */
export const DANDELION = {
  clip: 'twilight.dandelion',
  every: 2,
  aside: { x: 11, y: 5 },
  lets: 64,
  seeds: 5,
  up: 17,
} as const satisfies {
  clip: ClipName;
  [part: string]: unknown;
};

/** Whoever waits for the night to end on the land around the shell, never on it, and seconds from when it falls. */
export const EYES = {
  open: play('twilight.eyes'),
  leave: 'twilight.eyesLeave',
  places: [
    { x: 320, y: 140, after: 1.6 },
    { x: -324, y: 138, after: 2.3 },
    { x: -338, y: -104, after: 3.1 },
  ],
} as const satisfies { leave: ClipName; [part: string]: unknown };
