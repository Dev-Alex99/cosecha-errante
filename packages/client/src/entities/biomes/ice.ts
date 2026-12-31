import { snowAt } from '../../art/biomes/snow.ts';
import { toAnyPath } from '../../art/land.ts';
import { RAMPS } from '../../art/palette.ts';
import { rnd } from '../../render/fx.ts';
import { lantern } from '../land.ts';
import { lastSky } from '../sky.ts';
import { glslRamp, type BiomeCard } from './biome.ts';

const BREATH_TINT = 0xf4f9f2;

/** Snow, frozen lakes and firs, with the northern lights over it at night. */
export const ice: BiomeCard = {
  pack: 'ice',
  sky: { dusk: 0x44508c, night: 0x284078, body: 0xd4deff, seconds: 2.4 },
  last: lastSky(0x3e3470, 0xd0bce8),
  props: [
    { clip: 'ice.fir', big: true, many: 34 },
    { clip: 'ice.spires', big: true, many: 11, light: { radius: 74, color: 0xa8e8ff, night: 0.62, halo: 0, up: 26 } },
    { clip: 'ice.sapling', many: 15 },
    { clip: 'ice.spire', many: 11 },
    { clip: 'ice.boulder', many: 12 },
    { clip: 'ice.crystals', many: 6, light: { radius: 44, color: 0xb0fff0, night: 0.8, halo: 0, up: 10 } },
  ],
  animal: { clip: 'ice.penguin', many: 0 },
  air: [
    { clip: 'ice.far', many: 94, near: 1, vx: -62, vy: 26, sway: 7, beat: 0.5, day: 1, night: 1 },
    { clip: 'ice.snow', many: 54, near: 1.2, vx: -104, vy: 44, sway: 10, beat: 0.4, day: 1, night: 1 },
    { clip: 'ice.near', many: 14, near: 1.7, vx: -190, vy: 74, sway: 13, beat: 0.35, day: 1, night: 1 },
  ],
  surfaces: {
    // It is frozen: only what is under the ice goes by, slower.
    liquid: `
      vec2 low = (land - vec2(uScroll * 0.45, 0.0)) * 0.6;
      float level = cloud(low).g * 0.6 + cloud(low * vec2(0.5, 0.8) + 40.0).r * 0.55 - 0.06;
      return ${glslRamp(RAMPS.ice)}[clamp(int((level * 0.9 + 0.12 - deep * 0.321) * 4.0), 0, 3)];`,
    // The snow glitters, each point in its moment.
    shell: `
      float when = fract(uTime * 0.35 + cloud(at + 17.0).b * 7.0);
      return color.r > 0.72 && cloud(at).b > 0.985 && when < 0.16 ? vec3(1.0) : color;`,
    // Snow that the wind drags along the floor. Without it, it lies there and goes with the land.
    veil: `
      float gone = uScroll * mix(1.0, 5.0, uWind) + uTime * 62.0;
      float edge = drift(gone, 0.31, vec2(0.22, 2.6));
      if (edge < 0.0 || cloud(floor(vWorld + vec2(gone, 0.0)) * vec2(0.5, 1.0)).b < 0.62) return vec4(0.0);
      float alpha = 0.5 * mix(1.0, 0.35, uDark) * (over ? 1.0 - uDark : 1.0);
      return vec4(0.969, 0.984, 0.949, 1.0) * alpha * min(1.0, edge * 9.0);`,
    // The northern lights: curtains that fold slowly, and what of them the ice gives back.
    glow: `
      float w = vWorld.x * 0.011 + vWorld.y * 0.005;
      float fold = sin(w * 2.1 + uTime * 0.21 + sin(vWorld.y * 0.02 + uTime * 0.13) * 1.3) * 0.5 + 0.5;
      float fine = sin(w * 9.0 - uTime * 0.5 + sin(w * 3.0) * 2.0) * 0.5 + 0.5;
      vec3 hue = mix(vec3(0.35, 1.0, 0.72), vec3(0.74, 0.5, 1.0), sin(w * 1.4 - uTime * 0.16) * 0.5 + 0.5);
      return hue * fold * fold * (0.62 + 0.38 * fine) * (over ? 0.08 : deep < 0.0 ? 0.55 : 0.95);`,
  },
  small: [
    ['ice.tuft', 6],
    ['ice.pebble', 3],
    ['ice.bloom', 1],
  ],
  rim: 'ice.rim',
  // A heap of snow at the foot of each lantern.
  fixed: [{ clip: 'ice.rim', pick: 3, places: lantern.places.map(({ x, y }) => ({ x, y: y + 2 })) }],
  print: { clip: 'ice.print', light: null },
  puff: 'ice.puff',
  head: 'ice.head',
  breath: 'ice.breath',
  step: null,
  track: { clip: 'ice.tracks', seconds: 22, on: (x, y) => snowAt(x, y, toAnyPath) > 0.01 },
  // In the cold, everybody's breath is seen.
  exhale(fx, x, y, way) {
    const vx = way * rnd(8, 16),
      vy = rnd(-9, -3);
    fx.add('px', x + way * 7, y - 5, { vx, vy, g: -8, tint: BREATH_TINT, life: 0.9, from: 0.6, to: 1.5, alpha: 0.75 });
  },
  bright: true,
  // The northern lights come on behind the night. Snow that shines goes with the day.
  turn: {
    // Pink over the snow, which with gold would be sand.
    gold: 0xffc4cc,
    curtain: [RAMPS.ice[4], '#5affb8', '#9c7aff'],
    spark(fx, x, y, falls) {
      const tint = falls ? 0xa2dcea : BREATH_TINT;
      fx.add('px', x, y, { vx: rnd(-60, -20), vy: rnd(-26, -4), life: rnd(0.4, 0.9), tint, from: 1.2, to: 0.3 });
    },
  },
  ambience: { air: 'wind', gain: -7, meadow: false },
};
