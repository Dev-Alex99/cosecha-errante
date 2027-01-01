/** The colours of the sky, as what is left of each channel of the colour by day: the sky can only darken. */
export interface Sky {
  /** Halfway to the night, and the whole night, far from every light. */
  dusk: number;
  night: number;
  /** Bodies never get darker than this, so that nobody is lost in the dark. */
  body: number;
  /** What it takes to go from day to night and back. */
  seconds: number;
}

/** That of the last night, and what it turns into when it ends: the same night, and gold until it is day. */
export interface LastSky {
  falls: Sky;
  ends: Sky;
}
/** It always falls red. How dark it gets depends on how light the floor of that place is. */
export function lastSky(night: number, body: number): LastSky {
  const falls = { dusk: 0xa85068, night, body, seconds: 3 };
  return { falls, ends: { ...falls, dusk: 0xffb878, seconds: 4 } };
}

/** Where there is no biome yet. */
export const LAST_SKY = lastSky(0x50346c, 0xc4a8d6);

export const MEADOW: Sky = { dusk: 0x84608c, night: 0x463e84, body: 0xb8aede, seconds: 3 };
/** The one of the scene that opens the game: the last sun and the first one are of gold. */
export const GOLDEN: Sky = { ...MEADOW, dusk: 0xffb878 };
