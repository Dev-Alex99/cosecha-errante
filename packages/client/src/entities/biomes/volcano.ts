import { RAMPS } from '../../art/palette.ts';
import { rnd } from '../../render/fx.ts';
import { lastSky } from '../sky.ts';
import { glsl, glslRamp, type BiomeCard } from './biome.ts';

const LAVA_LIGHT = { color: 0xffa060, night: 1, halo: 0 } as const;
const ASH_TINT = 0x937676;

/** Dark stone, rivers of lava, small volcanoes that smoke, and ash and embers in the air. */
export const volcano: BiomeCard = {
  pack: 'volcano',
  sky: { dusk: 0xc4646c, night: 0x4a2e60, body: 0xccb0d0, seconds: 3 },
  last: lastSky(0x3e2650, 0xc4a8d6),
  props: [
    { clip: 'volcano.columns', big: true, many: 32 },
    {
      clip: 'volcano.cone',
      crown: { clip: 'volcano.smoke', up: 58 },
      big: true,
      room: true,
      many: 12,
      light: { ...LAVA_LIGHT, radius: 110, up: 34 },
    },
    { clip: 'volcano.spout', many: 10, light: { ...LAVA_LIGHT, radius: 84, up: 14 } },
    { clip: 'volcano.burnt', big: true, many: 18, light: { ...LAVA_LIGHT, radius: 46, up: 30 } },
    { clip: 'volcano.shards', many: 20 },
  ],
  animal: { clip: 'volcano.salamander', many: 0, light: { ...LAVA_LIGHT, radius: 30, up: 8 } },
  air: [
    { clip: 'volcano.ash', many: 71, near: 1.05, vx: -26, vy: 17, sway: 9, beat: 0.3, day: 1, night: 1 },
    { clip: 'volcano.ash', many: 21, near: 1.5, vx: -48, vy: 30, sway: 13, beat: 0.25, day: 1, night: 1 },
    {
      clip: 'volcano.ember',
      many: 40,
      near: 1.2,
      vx: -30,
      vy: -30,
      sway: 14,
      beat: 0.6,
      day: 0.6,
      night: 1,
      blinks: { light: null },
    },
  ],
  surfaces: {
    common: `
      // Of all that is on the shell, only what burns is so red. Heat runs along its cracks.
      bool volcanoBurns(vec3 color) { return color.r - color.b > 0.5; }
      float volcanoHeat(vec2 at) {
        float t = floor(uTime * 10.0);
        return cloud(at * 0.6 + vec2(t * 1.1, t * 0.4)).r;
      }`,
    // Lava: dark at its shore, and with a crust that floats on it.
    liquid: `
      float t = floor(uTime * 9.0) / 9.0;
      vec2 low = land - vec2(uScroll * 0.06, 0.0);
      float a = cloud(low - vec2(13.0, 6.0) * t).g;
      float b = cloud(low * vec2(0.5, 0.8) + vec2(6.0, 13.0) * t * 0.7 + 40.0).r;
      if (b > 0.6 && a > 0.52 && deep > 0.21) return vec3(0.28, 0.12, 0.2);
      float level = (a * 0.6 + b * 0.55 - 0.06) * 1.25 - 0.18 + min(0.0, deep * 0.574 - 0.289);
      if (b > 0.6 && a > 0.46 && deep > 0.21) level = 0.1;
      return ${glslRamp(RAMPS.lava.slice(1))}[clamp(int(level * 4.0), 0, 3)];`,
    shell: `
      if (!volcanoBurns(color)) return color;
      float hot = volcanoHeat(floor(vWorld));
      if (hot > 0.45) return hot > 0.62 ? ${glsl(RAMPS.lava[3])} : ${glsl(RAMPS.lava[2])};
      return hot > 0.3 ? ${glsl(RAMPS.lava[1])} : ${glsl(RAMPS.lava[0])};`,
    // The smoke of the volcanoes leaves its shade.
    veil: `
      float edge = drift(uScroll * 0.6 + uTime * 3.0, 0.42, vec2(0.4, 0.8));
      if (edge < 0.0) return vec4(0.0);
      float alpha = 0.26 * mix(1.0, 0.2, uDark) * (over ? 0.5 : 1.0) * (edge > 0.07 ? 1.0 : 0.55);
      return vec4(0.165, 0.063, 0.188, 1.0) * alpha;`,
    glow: `
      if (over) {
        if (own.a < 0.5 || !volcanoBurns(own.rgb)) return vec3(0.0);
        return vec3(1.0, 0.92, 0.85) * (0.45 + 0.55 * volcanoHeat(floor(vWorld)));
      }
      if (glow > 0.97) return vec3(1.0, 0.94, 0.8);
      return vec3(1.0, 0.5, 0.26) * glow * (0.9 + 0.1 * sin(uTime * 1.7 + land.x * 0.02));`,
  },
  small: [
    ['volcano.tuft', 6],
    ['volcano.pebble', 3],
    ['volcano.bloom', 1],
  ],
  rim: 'volcano.rim',
  fixed: [],
  print: { clip: 'volcano.print', light: { ...LAVA_LIGHT, radius: 62, up: 0 } },
  puff: 'volcano.puff',
  head: 'volcano.head',
  breath: null,
  // Ash, and some ember under it.
  step(fx, x, y, left) {
    const vx = rnd(-14, 14),
      vy = rnd(-12, -4);
    fx.add('px', x, y, { vx, vy, g: -6, tint: ASH_TINT, life: 0.5, from: 1.1, to: 0.3, alpha: 0.8 });
    if (left) fx.add('volcano.ember', x, y, { vx: rnd(-18, 18), vy: rnd(-40, -20), g: 30, life: 0.8, to: 0.4 });
  },
  track: null,
  // The ash that lies there catches fire as the night goes by, and the light puts it out.
  turn: {
    gold: 0xffc48c,
    curtain: null,
    spark(fx, x, y, falls) {
      const how = { vx: rnd(-26, 14), vy: rnd(-40, -14), g: 16, life: rnd(0.8, 1.5), to: 0.4 };
      if (falls) fx.add('volcano.ember', x, y, how);
      else fx.add('px', x, y, { ...how, tint: ASH_TINT, from: 1.5 });
    },
  },
  exhale: null,
  bright: false,
  ambience: { air: 'embers', gain: -6, meadow: false },
};
