import {} from './config.ts';

// The layout of a snapshot: whoever writes it (encode.ts) and whoever reads it (snapshot.ts) share it.

// 1/16 de píxel.
export const POS = 16;

/**
 * Bits of each thing. What does not fit stays at the edge of its own field and is counted. A place is up to 512 pixels
 * from the centre, and that of a shot or an event up to 1024, because they go on out of the shell: today they get to 920,
 * in the village. That of a player has 16 bits.
 */
export const KIND = 5;
/** How much a boss cries. */
export const WEEPS = 2;
export const STATE = 5;
export const CROP = 4;
export const STAGE = 3;

/** How many plots there are. */
export const PLOT_COUNT = 5;
export const PLACE = 14;
export const FAR_PLACE = 15;
export const OWNER = 3;
/** Those of a heap. */
export const UNITS = 5;

/** The owner of the shots that are not from any player. */
export const NOBODY = (1 << OWNER) - 1;

/** The stages of a plant with compost go after those of `Stage`: there was room, and a bit for each plot is not worth it. */
export const WITH_COMPOST = 4;
