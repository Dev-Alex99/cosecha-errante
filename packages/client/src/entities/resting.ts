import type { Sky } from './sky.ts';

// The day beside the village: how the beast rests there, and the light over it.

/**
 * How it lies down: seconds that it takes, and those before it leaves in which it gets up again. Its head goes to the
 * ground, and from there up and down with what it breathes.
 */
export const RESTS = { seconds: 1.1, up: 2.6, head: 7, breath: 1.4 } as const;
/** Seconds before it leaves when everybody starts to say goodbye. */
export const GOODBYE = 3.5;

/**
 * The sun goes down for as long as they rest, and night never falls: the light turns to gold from a part of the day on, and
 * it gets as dark as `most`.
 */
export const EVENING = {
  sky: { dusk: 0xffc48e, night: 0x8a6090, body: 0xf0c0a8, seconds: 5 },
  from: 0.3,
  most: 0.5,
} as const satisfies { sky: Sky; from: number; most: number };
