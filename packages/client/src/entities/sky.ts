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

export const MEADOW: Sky = { dusk: 0x84608c, night: 0x463e84, body: 0xb8aede, seconds: 3 };
