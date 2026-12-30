// Every colour that a drawing may use. docs/ARTE.md says what each one is for. A new one is a decision about the style, not
// about a drawing: add it here, and say in the pull request why none of these will do.

/** Each material, from its shade to its light. The shade leans to violet and the light to yellow, never to black or grey. */
export const RAMPS = {
  straw: ['#6b3a38', '#a5613a', '#d9943f', '#f6c85a', '#ffeb9c'],
  skin: ['#7a3c46', '#c06f58', '#eda877', '#ffd3a1'],
  hair: ['#3b1f35', '#6b3440', '#93503f'],
  linen: ['#4d3350', '#87616b', '#c39d84', '#efd9ae', '#fff4d0'],
  leather: ['#2b1a33', '#54303c', '#7f4c42'],

  leaf: ['#1c3f48', '#2b6b48', '#55993f', '#9cc94c', '#e0ee85'],
  stem: ['#2c3a3a', '#4a6340', '#7e8f48', '#b9bd68'],
  root: ['#3a2233', '#64403c', '#96694a', '#c69a66'],
  corn: ['#7a3d2c', '#bf6f28', '#efad34', '#fddb5e', '#fff6bd'],
  silk: ['#8c3a3a', '#c9663c', '#f0a860'],
  chili: ['#4a1138', '#8c1c3e', '#cf3339', '#f4683d', '#ffb465'],
  pumpkin: ['#5a2134', '#9c3a30', '#db6628', '#f9963a', '#ffcf6e'],
  /** Inside the mouth and the eyes of the awakened plants. */
  maw: ['#3a1230', '#5a2430'],

  tick: ['#29153f', '#48265f', '#76408c', '#ad6fb6', '#e6b5e0'],
  wasp: ['#6b4a86', '#b98bbf', '#f0d3cf', '#fff6e8'],
  stripe: ['#24123a', '#45235f', '#6f3d86'],
  wing: ['#3d5c8c', '#7fb6d9', '#c9ecf5'],
  locust: ['#241b4d', '#44418c', '#6d74c4', '#a6b4ee', '#e6ecff'],
  locustWing: ['#8c3a6e', '#d0719a', '#f7b8c4'],

  heart: ['#5a1540', '#9c2450', '#dd3f55', '#ff7a63', '#ffc48a'],
  hide: ['#1c2c47', '#2a4c5c', '#3f7070', '#64967b', '#97bd8c', '#cfe0a8'],
  shell: ['#33223f', '#573c4e', '#846258', '#b08c68', '#d9ba84', '#f3e0ae'],
  grass: ['#2c524b', '#3d7049', '#558b45', '#7cab4b', '#a9cb5c'],
  meadow: ['#2c4a4c', '#3a5e50', '#4d7355', '#658757'],
  soil: ['#3f2438', '#5e3643', '#84524a', '#aa7655', '#cda06c'],
  wetSoil: ['#2b1a33', '#40253a', '#5b3541', '#774a47'],
  stone: ['#767089', '#e8e4f0'],
  fire: ['#cf3339', '#f4683d', '#ffb465', '#fff2a8'],

  // Of the biomes. The land is duller than the farm, and what falls on it, one step lighter.
  spring: ['#2c5a55', '#3d7659', '#5a955b', '#85b361', '#bcd57c'],
  woods: ['#1f4650', '#2c6857', '#468c55', '#79b257', '#bfd873'],
  blossom: ['#7d3f72', '#b8638f', '#e893ad', '#fbc6cb', '#fff0e8'],
  stream: ['#2b4a78', '#3d77a0', '#6fb3bf', '#c4e6d8'],
  snow: ['#5672a6', '#83a3cf', '#a9c7e3', '#cbe0ed', '#f4f9f2'],
  ash: ['#4b3a4a', '#6d5560', '#937676', '#bb9d8d', '#dcc5ac'],
  basalt: ['#1c1229', '#2e1e36', '#473046', '#664556', '#8d6468'],
  lava: ['#7a1f35', '#c23a34', '#f0702f', '#ffb046', '#ffe98a'],
  scorched: ['#3d2f3a', '#5d4740', '#806340', '#a58649', '#c9ac62'],
  ice: ['#24407a', '#3470ae', '#5fa9d3', '#a2dcea', '#e2faf6'],
  frost: ['#2a5260', '#3b6c6a', '#5d8f7b', '#8db593'],
  pine: ['#183a4c', '#24595c', '#387866', '#67a07c'],

  /** Only for the layer `team`, which takes the colour of each player. */
  team: ['#6e6e6e', '#a8a8a8', '#d8d8d8', '#ffffff'],
} as const;

/** The contour of everything that stands up. */
export const INK = '#1d1230';
/** What a body leaves on the ground. The only one that lets something through. */
export const SHADOW = '#0f0a246b';

/** Those that mean something. Nothing else is drawn with them. */
export const SIGNS = {
  /** Always the two together: with protanopia the red alone is lost on the grass. */
  danger: '#ff3b4e',
  dangerEdge: '#ffd0b0',
  /** The contour of what there is to pick up. */
  loot: '#fff0b0',
  /** The first moment of a blow, on whoever takes it. */
  flash: '#fff4d0',
  /** The eyes of whoever attacks, and those of an awakened plant. They shine in the dark. */
  eye: '#ffe25c',
  plantEye: '#fff27a',
  /** Those eyes when a blow is coming, and the spark of what shines. */
  spark: '#ffffff',
} as const;

export type Ramp = readonly Color[];
export type Color =
  | (typeof RAMPS)[keyof typeof RAMPS][number]
  | (typeof SIGNS)[keyof typeof SIGNS]
  | typeof INK
  | typeof SHADOW;

export const COLORS: ReadonlySet<string> = new Set([
  ...Object.values(RAMPS).flat(),
  ...Object.values(SIGNS),
  INK,
  SHADOW,
]);

/** One of them, for what is painted on the graphics card. */
export const colour = (hex: string): number => Number.parseInt(hex.slice(1), 16);
