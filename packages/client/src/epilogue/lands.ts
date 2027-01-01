import { Biome, type BiomeId } from '@ce/shared';
import { RAMPS } from '../art/palette.ts';
import { LANDS, tintOf, type Land, type Sun } from '../hill/country.ts';

// The land where the journey ends, by the light that there is then.

const { linen, corn, fire, blossom, locust, stream, stripe, leather } = RAMPS;

/** Further down, what stands out in the drawings (other nets of lava, other cracks) begins all in the same row. */
const ENDS = 90;
/** By the columns where there is least to see: between two nets of lava, and far from the blue ice. */
const PLACES: Readonly<Record<BiomeId, Land>> = {
  [Biome.Forest]: LANDS.forest,
  [Biome.Volcano]: { ...LANDS.fire, winds: [236, -20, 482, 216, 512], ends: ENDS },
  [Biome.Ice]: { ...LANDS.ice, winds: [180, 30, 446, 330, 768], ends: ENDS },
};
/** The one that stayed there, far away on the side where it goes. */
const FAR = 560;

/** The sun is its own: it comes up. */
export const dawnOf = (biome: BiomeId): Land & { sun: Sun } => ({
  ...PLACES[biome],
  at: FAR,
  sky: [linen[4], corn[4], fire[2], blossom[3], locust[3], stream[2], stream[1]],
  clouds: blossom[4],
  light: 0xffe9cf,
  shade: 0xffeedd,
  sun: { x: 470, y: 0, tint: tintOf(linen[4]), size: 7, alpha: 0.75, disc: true },
  blades: false,
});

export const nightOf = (biome: BiomeId): Land => ({
  ...PLACES[biome],
  at: FAR,
  sky: [locust[2], locust[1], stripe[1], locust[0], stripe[0], leather[0]],
  clouds: locust[1],
  light: 0x8f97cf,
  shade: 0x5a64a8,
  dust: tintOf(locust[2]),
  sun: null,
  blades: false,
});
