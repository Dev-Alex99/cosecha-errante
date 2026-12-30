import type { ClipName } from '../art/atlas.ts';
import type { BiomeName } from '../art/biomes.ts';
import { RAMPS } from '../art/palette.ts';
import type { Light } from '../render/lights.ts';
import type { Sky } from './sky.ts';

// Prototype of the biomes (#128): how each one is seen. Nothing of this changes how it is played.

/** Something that stands on the land. */
export interface Prop {
  clip: ClipName;
  /** What it carries over it, further from the ground: it moves a little more than its foot. */
  crown?: { clip: ClipName; up: number };
  /** Of its shadow, under everything. */
  big: boolean;
  /** Out of a hundred. */
  many: number;
  light?: Light;
  alive?: true;
}
/** Something in the air. Speeds are in units per second, over the beast. */
export interface Flake {
  clip: ClipName;
  many: number;
  /** How close to whoever looks: with 1, it moves as the shell does. */
  near: number;
  vx: number;
  vy: number;
  /** How far the wind moves it from its way, and how many times per second. */
  sway: number;
  beat: number;
  /** Only at night, or a part of them by day. */
  day: number;
  night?: number;
  /** It lights up and goes out. */
  blinks?: true;
}
export interface Biome {
  name: BiomeName;
  sky: Sky;
  props: readonly Prop[];
  air: readonly Flake[];
  /** The colours of what flows, from the darkest. */
  liquid: readonly string[];
  /** Its speed on each axis, how much slower its bottom goes by, and how wide its waves are. */
  flow: readonly [x: number, y: number, deep: number, wide: number];
  /** What its light is like at night: 0 nothing, 1 lava, 2 the northern lights. */
  shines: 0 | 1 | 2;
  /** What passes over the floor: its colour, how opaque it is, how much of the floor it takes, its speed and its size. */
  veil: { color: string; alpha: number; much: number; speed: number; size: readonly [number, number]; night: number };
  print: ClipName;
  puff: ClipName;
  head: ClipName;
  /** Of what grows on the shell: on the grass, with how many of ten, and on its edge. */
  small: readonly (readonly [ClipName, number])[];
  rim: ClipName;
}

const FOREST: Biome = {
  name: 'forest',
  sky: { dusk: 0x9a6a90, night: 0x384482, body: 0xc4c0ea, seconds: 3 },
  props: [
    { clip: 'forest.trunk', crown: { clip: 'forest.cherry', up: 0 }, big: true, many: 28 },
    { clip: 'forest.trunk', crown: { clip: 'forest.oak', up: 0 }, big: true, many: 34 },
    { clip: 'forest.stem', crown: { clip: 'forest.young', up: 0 }, big: false, many: 18 },
    { clip: 'forest.bush', big: false, many: 16 },
    { clip: 'forest.reeds', big: false, many: 9 },
    { clip: 'forest.menhir', big: false, many: 6, light: { radius: 34, color: 0xb8f0a0, night: 0.6, halo: 0, up: 14 } },
    {
      clip: 'forest.mushrooms',
      big: false,
      many: 8,
      light: { radius: 44, color: 0xffb8d8, night: 0.85, halo: 0, up: 10 },
    },
    { clip: 'forest.deer', big: false, many: 0, alive: true },
  ],
  air: [
    { clip: 'forest.petal', many: 46, near: 1.1, vx: -34, vy: 20, sway: 13, beat: 0.45, day: 1 },
    { clip: 'forest.petal', many: 16, near: 1.5, vx: -58, vy: 34, sway: 20, beat: 0.35, day: 1 },
    { clip: 'forest.bird', many: 3, near: 1.7, vx: 52, vy: -9, sway: 16, beat: 0.12, day: 1, night: 0 },
    { clip: 'forest.butterfly', many: 7, near: 1, vx: -9, vy: 3, sway: 24, beat: 0.23, day: 1, night: 0 },
    { clip: 'forest.firefly', many: 26, near: 1, vx: -5, vy: -2, sway: 15, beat: 0.16, day: 0, blinks: true },
  ],
  liquid: RAMPS.stream,
  flow: [9, 5, 0.12, 1],
  shines: 0,
  veil: { color: '#14305c', alpha: 0.24, much: 0.5, speed: 1, size: [0.55, 1.5], night: 0.3 },
  print: 'forest.print',
  puff: 'forest.puff',
  head: 'forest.head',
  small: [
    ['forest.tuft', 5],
    ['forest.bloom', 4],
    ['forest.pebble', 1],
  ],
  rim: 'forest.rim',
};

const LAVA_LIGHT = { color: 0xffa060, night: 1, halo: 0 } as const;
const VOLCANO: Biome = {
  name: 'volcano',
  sky: { dusk: 0xc4646c, night: 0x4a2e60, body: 0xccb0d0, seconds: 3 },
  props: [
    { clip: 'volcano.columns', big: true, many: 32 },
    {
      clip: 'volcano.cone',
      crown: { clip: 'volcano.smoke', up: 58 },
      big: true,
      many: 12,
      light: { ...LAVA_LIGHT, radius: 110, up: 34 },
    },
    { clip: 'volcano.spout', big: false, many: 10, light: { ...LAVA_LIGHT, radius: 84, up: 14 } },
    { clip: 'volcano.burnt', big: true, many: 18, light: { ...LAVA_LIGHT, radius: 46, up: 30 } },
    { clip: 'volcano.shards', big: false, many: 20 },
    { clip: 'volcano.salamander', big: false, many: 0, alive: true, light: { ...LAVA_LIGHT, radius: 30, up: 8 } },
  ],
  air: [
    { clip: 'volcano.ash', many: 60, near: 1.05, vx: -26, vy: 17, sway: 9, beat: 0.3, day: 1 },
    { clip: 'volcano.ash', many: 18, near: 1.5, vx: -48, vy: 30, sway: 13, beat: 0.25, day: 1 },
    { clip: 'volcano.ember', many: 34, near: 1.2, vx: -30, vy: -30, sway: 14, beat: 0.6, day: 0.6, blinks: true },
  ],
  liquid: [RAMPS.lava[1], RAMPS.lava[2], RAMPS.lava[3], RAMPS.lava[4]],
  flow: [13, 6, 0.06, 1],
  shines: 1,
  veil: { color: '#2a1030', alpha: 0.26, much: 0.42, speed: 0.6, size: [0.4, 0.8], night: 0.2 },
  print: 'volcano.print',
  puff: 'volcano.puff',
  head: 'volcano.head',
  small: [
    ['volcano.tuft', 6],
    ['volcano.pebble', 3],
    ['volcano.bloom', 1],
  ],
  rim: 'volcano.rim',
};

const ICE: Biome = {
  name: 'ice',
  sky: { dusk: 0x44508c, night: 0x284078, body: 0xd4deff, seconds: 3 },
  props: [
    { clip: 'ice.fir', big: true, many: 34 },
    { clip: 'ice.spires', big: true, many: 11, light: { radius: 74, color: 0xa8e8ff, night: 0.62, halo: 0, up: 26 } },
    { clip: 'ice.sapling', big: false, many: 15 },
    { clip: 'ice.spire', big: false, many: 11 },
    { clip: 'ice.boulder', big: false, many: 12 },
    { clip: 'ice.crystals', big: false, many: 6, light: { radius: 44, color: 0xb0fff0, night: 0.8, halo: 0, up: 10 } },
    { clip: 'ice.penguin', big: false, many: 0, alive: true },
  ],
  air: [
    { clip: 'ice.far', many: 80, near: 1, vx: -62, vy: 26, sway: 7, beat: 0.5, day: 1 },
    { clip: 'ice.snow', many: 46, near: 1.2, vx: -104, vy: 44, sway: 10, beat: 0.4, day: 1 },
    { clip: 'ice.near', many: 12, near: 1.7, vx: -190, vy: 74, sway: 13, beat: 0.35, day: 1 },
  ],
  liquid: [RAMPS.ice[0], RAMPS.ice[1], RAMPS.ice[2], RAMPS.ice[3]],
  flow: [0, 0, 0.45, 0.6],
  shines: 2,
  veil: { color: '#f7fbf2', alpha: 0.5, much: 0.36, speed: 5, size: [0.22, 2.6], night: 0.35 },
  print: 'ice.print',
  puff: 'ice.puff',
  head: 'ice.head',
  small: [
    ['ice.tuft', 6],
    ['ice.pebble', 3],
    ['ice.bloom', 1],
  ],
  rim: 'ice.rim',
};

export const BIOMES: Readonly<Record<BiomeName, Biome>> = { forest: FOREST, volcano: VOLCANO, ice: ICE };

const NAMES: Readonly<Record<string, BiomeName>> = { bosque: 'forest', volcan: 'volcano', hielo: 'ice' };
/** What the address asks for: `?bioma=bosque`, or several to walk through them, each one for `cada` seconds. */
export interface Route {
  biomes: readonly Biome[];
  /** Units of land that each one lasts, and those until the first change. */
  each: number;
  first: number;
  /** `?vista=lejos`: the whole beast. */
  far: boolean;
}
export function routeOf(search: string): Route | null {
  const asked = new URLSearchParams(search);
  const biomes = (asked.get('bioma') ?? '').split(',').flatMap((name) => (name in NAMES ? BIOMES[NAMES[name]] : []));
  if (biomes.length === 0) return null;
  const seconds = Number(asked.get('cada')) || 45;
  return {
    biomes,
    // Only one border is known at a time: the next one cannot be on the screen before this one has left it.
    each: Math.max(seconds * 34, 1900),
    first: (Number(asked.get('primero')) || 8) * 34,
    far: asked.get('vista') === 'lejos',
  };
}
/** The pairs of the address that must stay when the page changes it. */
export function keepRoute(search: string): string {
  const asked = new URLSearchParams(search);
  return ['bioma', 'cada', 'primero', 'vista', 'estilo']
    .flatMap((key) => (asked.has(key) ? `&${key}=${asked.get(key)}` : []))
    .join('');
}
