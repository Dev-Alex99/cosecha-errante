import { bareClips } from './bare.ts';
import { dressedClips } from './dressed.ts';
import { LAST_STAGE, STAGE, tailor } from './queen.ts';

// All that each Queen does, for the drawings that share it out between several packs: it is drawn once, for the first one
// that asks.

const once = <T>(make: () => T): (() => T) => {
  let made: T | undefined;
  return () => (made ??= make());
};

export const nestTailor = once(() => tailor(STAGE));
export const lastTailor = once(() => tailor(LAST_STAGE, true));
export const nestDressed = once(() => dressedClips(nestTailor()));
export const lastDressed = once(() => dressedClips(lastTailor()));
export const lastBare = once(() => bareClips(lastTailor()));
