import type { ClipName } from '../../art/atlas.ts';
import type { BiomePack } from '../../art/drawing.ts';
import { hex } from '../../art/pixels.ts';
import type { Fx } from '../../render/fx.ts';
import type { Light } from '../../render/lights.ts';
import type { AirName } from '../../sound/airs.ts';
import type { LastSky, Sky } from '../sky.ts';

/** Something that stands on the land. */
export interface Prop {
  clip: ClipName;
  /** What it carries over it, `up` from the ground: it moves a little more than its foot. */
  crown?: { clip: ClipName; up: number };
  /** It does not go under the beast. */
  big?: true;
  /** Nor does it stand so low on the screen that only its top is seen. */
  room?: true;
  /** Out of the sum of all of them. */
  many: number;
  light?: Light;
}

/** Something in the air. Speeds are in units per second, over the beast. */
export interface Flake {
  clip: ClipName;
  /** In each piece of sky of `SKY` (render/air.ts). */
  many: number;
  /** How close to whoever looks: with 1, it moves as the shell does. */
  near: number;
  vx: number;
  vy: number;
  /** How far the wind moves it from its way, and how many times per second. */
  sway: number;
  beat: number;
  /** Which part of them there is by day and at night. */
  day: number;
  night: number;
  /** It lights up and goes out, and the first ones of them light the floor. */
  blinks?: { light: Light | null };
}

/**
 * What moves over its surfaces: the bodies of functions in GLSL, written with what `COMMON` of render/surfaces.ts gives.
 * Colours go from 0 to 1, and `cloud` is the only noise there is.
 */
export interface Surfaces {
  /** What the other four share. Its names are of all the biomes: they start with its own. */
  common?: string;
  /** `vec3 (vec2 land, float deep)`: what flows or freezes there. `deep` goes from 0, at its shore, to 1. */
  liquid: string;
  /** `vec3 (vec3 color, vec2 at)`: the shell, with what the wind or the heat does to it. */
  shell: string;
  /** `vec4 (vec2 land, bool over)`: what passes over the floor, already multiplied by its opacity. `over`: the shell. */
  veil: string;
  /** `vec3 (vec2 land, float deep, float glow, bool over, vec4 own)`: its light at night. `own`: the shell there. */
  glow: string;
}

/** How a biome is seen. What it changes of the game is in shared. */
export interface BiomeCard {
  /** Its drawings. Its pictures of code are in art/biomes/. */
  pack: BiomePack;
  sky: Sky;
  /** Of the last night, if the pass is there. */
  last: LastSky;
  props: readonly Prop[];
  /** Here and there, wherever it is. */
  animal: Prop;
  air: readonly Flake[];
  surfaces: Surfaces;
  /** Of what grows on the shell: on the grass, with how many of ten, on its edge, and at a place of its own. */
  small: readonly (readonly [ClipName, number])[];
  rim: ClipName;
  fixed: readonly { clip: ClipName; pick: number; places: readonly { x: number; y: number }[] }[];
  /** What each foot of the beast leaves on the land, the light it gives while its clip lasts and what it raises. */
  print: { clip: ClipName; light: Light | null };
  puff: ClipName;
  /** What it wears on its head, and what is seen of its breath at each step. */
  head: ClipName;
  breath: ClipName | null;
  /** Of whoever plays. A step, with one foot or the other. */
  step: ((fx: Fx, x: number, y: number, left: boolean) => void) | null;
  /** What it leaves on the shell, only where `on` says, and for how many seconds. */
  track: { clip: ClipName; seconds: number; on: (x: number, y: number) => boolean } | null;
  /** Its floor is as light as whoever plays: they have a line of ink around them there. */
  bright: boolean;
  /** The air that they breathe out, to the side they look at. */
  exhale: ((fx: Fx, x: number, y: number, way: 1 | -1) => void) | null;
  /**
   * How its days end and begin. `gold`: what is left of each colour with the sun so low. `curtain`: the colours of the light
   * that folds around the shell once the night is there. `spark`: one of what the line between the day and the night raises,
   * `falls` with the night and otherwise with the day.
   */
  turn: {
    gold: number;
    curtain: readonly string[] | null;
    spark: (fx: Fx, x: number, y: number, falls: boolean) => void;
  };
  /** What is always heard there, and how loud. `meadow`: over the recorded birds and crickets, which otherwise go. */
  ambience: { air: AirName; gain: number; meadow: boolean };
}

/** A colour of the palette for a shader. */
export const glsl = (color: string): string =>
  `vec3(${hex(color)
    .map((channel) => (channel / 255).toFixed(4))
    .join(', ')})`;
/** Several, from the darkest. */
export const glslRamp = (colors: readonly string[]): string => `vec3[${colors.length}](${colors.map(glsl).join(', ')})`;
