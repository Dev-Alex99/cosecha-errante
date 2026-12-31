import { RAMPS, colour } from '../../art/palette.ts';
import { rnd } from '../../render/fx.ts';
import { LAST_SKY } from '../sky.ts';
import { glslRamp, type BiomeCard } from './biome.ts';

/** The wood in spring: cherry trees in flower, a stream and petals everywhere. */
export const forest: BiomeCard = {
  pack: 'forest',
  sky: { dusk: 0x9a6a90, night: 0x384482, body: 0xc4c0ea, seconds: 3 },
  last: LAST_SKY,
  props: [
    { clip: 'forest.trunk', crown: { clip: 'forest.cherry', up: 0 }, big: true, many: 28 },
    { clip: 'forest.trunk', crown: { clip: 'forest.oak', up: 0 }, big: true, many: 34 },
    { clip: 'forest.stem', crown: { clip: 'forest.young', up: 0 }, many: 18 },
    { clip: 'forest.bush', many: 16 },
    { clip: 'forest.reeds', many: 9 },
    { clip: 'forest.menhir', many: 6, light: { radius: 34, color: 0xb8f0a0, night: 0.6, halo: 0, up: 14 } },
    { clip: 'forest.mushrooms', many: 8, light: { radius: 44, color: 0xffb8d8, night: 0.85, halo: 0, up: 10 } },
  ],
  animal: { clip: 'forest.deer', many: 0 },
  air: [
    { clip: 'forest.petal', many: 54, near: 1.1, vx: -34, vy: 20, sway: 13, beat: 0.45, day: 1, night: 1 },
    { clip: 'forest.petal', many: 19, near: 1.5, vx: -58, vy: 34, sway: 20, beat: 0.35, day: 1, night: 1 },
    { clip: 'forest.bird', many: 3, near: 1.7, vx: 52, vy: -9, sway: 16, beat: 0.12, day: 1, night: 0 },
    { clip: 'forest.butterfly', many: 8, near: 1, vx: -9, vy: 3, sway: 24, beat: 0.23, day: 1, night: 0 },
    {
      clip: 'forest.firefly',
      many: 30,
      near: 1,
      vx: -5,
      vy: -2,
      sway: 15,
      beat: 0.16,
      day: 0,
      night: 1,
      blinks: { light: { radius: 20, color: 0xc8f890, night: 0.7, halo: 0, up: 0 } },
    },
  ],
  surfaces: {
    // What is at the bottom goes by slower than the shore: it is further away.
    liquid: `
      float t = floor(uTime * 9.0) / 9.0;
      vec2 low = land - vec2(uScroll * 0.12, 0.0);
      float level = cloud(low - vec2(9.0, 5.0) * t).g * 0.6 - 0.06;
      level += cloud(low * vec2(0.5, 0.8) + vec2(5.0, 9.0) * t * 0.7 + 40.0).r * 0.55;
      // Ripples along the shore.
      if (deep < 0.24) level += 0.24 * step(0.5, fract(deep * 6.9 + 2.1 + t * 0.5));
      return ${glslRamp(RAMPS.stream)}[clamp(int(level * 4.0), 0, 3)];`,
    // Gusts that comb the grass.
    shell: `
      if (color.g < color.r * 1.12 || color.g < color.b * 1.2) return color;
      vec2 blown = at * vec2(0.7, 1.5) + vec2(uTime * 38.0, -uTime * 16.0);
      float gust = cloud(blown).r * 0.75 + cloud(blown).g * 0.25;
      return gust < 0.6 ? color : color * (gust > 0.66 ? vec3(1.16, 1.13, 1.04) : vec3(1.08, 1.06, 1.02));`,
    // Shadows of clouds, and between them the sun: warm shafts that go by with the wood.
    veil: `
      float edge = drift(uScroll + uTime * 3.0, 0.5, vec2(0.55, 1.5));
      if (edge >= 0.0) {
        float alpha = 0.24 * mix(1.0, 0.3, uDark) * (over ? 0.5 : 1.0) * (edge > 0.07 ? 1.0 : 0.55);
        return vec4(0.08, 0.19, 0.36, 1.0) * alpha;
      }
      float across = land.x * 0.8 + land.y * 0.6;
      float ray = cloud(vec2(across * 0.35, 30.0)).r * 0.6 + cloud(vec2(across * 0.8, 12.0)).g * 0.4;
      if (ray < 0.54) return vec4(0.0);
      return vec4(1.0, 0.92, 0.5, 1.0) * (ray > 0.62 ? 0.17 : 0.09) * (1.0 - uDark);`,
    // The moon on the water.
    glow: `
      float t = floor(uTime * 6.0) / 6.0;
      if (over || deep < 0.0 || cloud(land * vec2(0.8, 1.6) - vec2(9.0, 5.0) * t).g < 0.6) return vec3(0.0);
      return vec3(0.5, 0.64, 0.8);`,
  },
  small: [
    ['forest.tuft', 5],
    ['forest.bloom', 4],
    ['forest.pebble', 1],
  ],
  rim: 'forest.rim',
  fixed: [],
  print: { clip: 'forest.print', light: null },
  puff: 'forest.puff',
  head: 'forest.head',
  breath: null,
  // Petals that were on the grass.
  step(fx, x, y, left) {
    if (left) fx.add('forest.petal', x, y, { vx: rnd(-26, 26), vy: rnd(-34, -14), g: 70, life: 0.7, from: 1, to: 1 });
  },
  track: null,
  // Petals that the wind of the evening takes, and those that the light wakes up.
  turn: {
    gold: 0xffbc7c,
    curtain: null,
    spark(fx, x, y, falls) {
      const tint = colour(falls ? RAMPS.blossom[1] : RAMPS.straw[4]);
      fx.add('px', x, y, { vx: rnd(-90, -30), vy: rnd(-34, -8), life: rnd(0.5, 1.1), tint, from: 1.2, to: 0.4 });
    },
  },
  exhale: null,
  bright: false,
  ambience: { air: 'leaves', gain: -9, meadow: true },
};
