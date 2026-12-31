import { INK, RAMPS, SIGNS, type Color, type Ramp } from './palette.ts';
import { PETALS, blossom, type Halves, type Pose } from './parts.ts';
import { noise } from './pixels.ts';
import { clamp, dice, lerp, type P } from './rock.ts';
import { Sketch } from './sketch.ts';
import { antler, stag, type Stag } from './stag.ts';
import { FEET, SIZE, stagPen } from './stag-snow.ts';

// How the White Hunger ends: the summer that it had in it gets out, it thaws from its back down until only its antlers are
// left, standing in the water, and they are trees again and flower.

const { corn: CORN, stream: STREAM, spring: SPRING, leaf: LEAF, root: ROOT, ice: ICE, snow: SNOW } = RAMPS;
export const LAST: Stag = {
  mane: 0.2,
  wind: 0,
  gold: 1,
  jaw: 0.7,
  lit: 1,
  looks: 0.14,
  head: [-10, -12],
  eyes: SIGNS.spark,
};

/** The blow that ends it. All its light comes out at once. */
export function bang(): Halves {
  const { ground, legs, body, glow } = stag({ ...LAST, lean: -1 });
  return {
    ground,
    glow: rays(
      legs
        .add(body)
        .add(glow)
        .repaint(() => SIGNS.flash),
      1,
      SIGNS.flash,
    ),
  };
}
/** Around what it had in its belly. */
function rays(on: Sketch, much: number, color: Color, turn = 0): Sketch {
  const [x, y] = [FEET.x - 2, FEET.y - 47];
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12 + turn) * Math.PI * 2,
      long = (i % 2 ? 80 : 58) * much * (Math.sin(a) > 0 ? 0.5 : 1);
    const [c, s] = [Math.cos(a), Math.sin(a)],
      wide = 6 * Math.min(1, much * 1.3);
    on.poly(
      [
        [x - s * wide, y + c * wide],
        [x + c * long, y + s * long * 0.85],
        [x + s * wide, y - c * wide],
      ],
      color,
    );
  }
  return on;
}
/** It gets out between its ribs, more each time. */
export function dawns(t: number): Halves {
  const pose = stag({ ...LAST, turn: t });
  const light = new Sketch(SIZE.width, SIZE.height).add(pose.glow);
  rays(light, 0.4 + t * 0.55, CORN[3], t * 0.05);
  rays(light, 0.28 + t * 0.42, CORN[4], t * 0.05);
  const [x, y] = [FEET.x - 2, FEET.y - 47];
  light.ball(x, y, 10 + t * 14, 8 + t * 11, [CORN[3]]).ball(x, y, 8.6 + t * 13, 6.8 + t * 10.2, [CORN[4]]);
  return { ...pose, glow: light };
}

/** What is under it: water with the sky in it, and what grows around. `grown`: from 0 to 1. */
function pool(wide: number, grown: number, turn: number): Sketch {
  const ground = stagPen();
  ground.paint([-70, -24, 70, 24], (x, y) => {
    const rough = (noise(x + 100, y * 2 + 100, 9) - 0.5) * 0.3;
    const water = Math.hypot(x / (52 * wide), y / (15 * wide)) + rough,
      grass = Math.hypot(x / 66, y / 20) + (noise(x + 40, y * 2 + 40, 5) - 0.5) * 0.36;
    if (water < 0.8) {
      const glint = noise(x * 0.45 + 60 + turn * 9, y * 2.6 + 60, 3);
      return glint > 0.76 ? STREAM[3] : water > 0.62 ? STREAM[2] : STREAM[1];
    }
    if (water < 0.94) return SPRING[0];
    if (grass < grown * 1.02)
      return grass > grown * 0.84 ? SPRING[4] : noise(x + 9, y * 2 + 9, 4) > 0.5 ? SPRING[3] : SPRING[2];
    return null;
  });
  return ground.on;
}

/** Where its antlers end up: at their place on its head, and then on the ground. */
const crown = (t: number): P => [lerp(36, 5, t), lerp(-83, 3, clamp(t * 1.24 - 0.04))];

/** It melts from its back down, and runs into the pool. `t`: from 0 to 1, when nothing is left of it. */
export function thaws(t: number): Halves {
  const { width, height } = SIZE;
  // Without its antlers, which do not melt.
  const pose = stag({ ...LAST, looks: 0.14 - t * 0.12, head: [-10 + t * 8, -12 + t * 18], turn: t, bare: true });
  const from = pose.legs.add(pose.body).add(pose.glow);
  const out = new Sketch(width, height);
  for (let x = 0; x < width; x++) {
    // Each drop at its own pace: some hang behind.
    const slow = noise(x + 300, 7, 7) * 0.3 + dice(x >> 1, 3) * 0.12;
    const left = clamp(1.04 - t * (1.4 - slow));
    if (left < 0.1) continue;
    for (let y = 0; y < height; y++) {
      const color = from.colorAt(y * width + x);
      if (!color || y > FEET.y + 3) continue;
      const to = Math.round(FEET.y - (FEET.y - y) * left);
      const wet = noise(x + 60, y + 60, 8) < t * 1.25;
      out.dot(
        x,
        to,
        !wet || color === INK
          ? color
          : (ICE as readonly Color[]).includes(color)
            ? STREAM[2]
            : STREAM[(x + to) % 7 ? 1 : 3],
      );
      // What runs down.
      if (dice(x, y, 5) < 0.016)
        out.rect(x, to, 1, Math.min(FEET.y + 2 - to, 3 + Math.floor(dice(x, y, 6) * 9)), STREAM[2]);
    }
  }
  const front = stagPen(out),
    light = stagPen();
  const { x, y } = FEET;
  const heart = 9 * (1 - t * 0.55);
  light.on
    .ball(x - 2 + t * 6, y - 47 * (1 - t) - 5, heart * 1.4, heart, [CORN[3]])
    .ball(x - 2 + t * 6, y - 47 * (1 - t) - 5, heart * 0.8, heart * 0.6, [CORN[4]]);
  trees(front, light, crown(t), 0.14 * (1 - t), 0);
  return { ground: pool(0.3 + t * 0.62, 0, t), body: front.on.contour(INK), glow: light.on };
}

/** The colour of its ice goes, and that of bark comes back. */
const bark = (warm: number): Ramp =>
  warm < 0.34 ? ICE.slice(1) : warm < 0.67 ? [ROOT[0], ICE[1], SNOW[1], ICE[3]] : ROOT;
function trees(
  front: ReturnType<typeof stagPen>,
  light: ReturnType<typeof stagPen>,
  at: P,
  looks: number,
  warm: number,
): void {
  const how: Stag = { looks },
    lit = warm < 0.34 ? 0.5 : 0;
  antler(front, light, how, at, 1, lit, bark(warm));
  antler(front, light, how, at, -1, lit, bark(warm));
}

/** Two bare trees in the water that are not bare any more. `grown`: from 0 to 1. */
export function garden(grown: number): Pose {
  const front = stagPen(),
    light = stagPen();
  const at = crown(1);
  trees(front, light, at, 0, Math.min(1, grown * 2.6));
  const wood = front.on.pixels.slice();
  front.on.contour(INK);
  // Flowers all over them, from the lowest ones up.
  const { width } = SIZE;
  const buds: [number, number, number][] = [];
  for (let i = 0; i < wood.length; i++) {
    const [px, py] = [i % width, Math.floor(i / width)];
    if (!wood[i] || wood[i] === INK || dice(px, py, 41) > 0.14) continue;
    if (buds.some(([bx, by]) => Math.hypot(bx - px, by - py) < 5)) continue;
    buds.push([px, py, clamp((grown - 0.25 - ((FEET.y - py) / 60) * 0.3 - dice(px, py, 42) * 0.15) / 0.3)]);
  }
  for (const [n, [px, py, open]] of buds.entries()) {
    if (open <= 0) continue;
    if (n % 5 === 4 && open > 0.5) front.on.ball(px, py, 3, 1.8, LEAF.slice(2));
    blossom(front.on, px, py, open * 1.15, PETALS[n % 4 === 1 ? 'white' : 'pink']);
  }
  // And around the water.
  for (let i = 0; i < 13; i++) {
    const a = ((i + dice(i, 43) * 0.7) / 13) * Math.PI * 2,
      open = clamp((grown - 0.3 - dice(i, 44) * 0.4) / 0.3);
    if (open > 0)
      blossom(
        front.on,
        Math.round(FEET.x + Math.cos(a) * 52),
        Math.round(FEET.y + Math.sin(a) * 14),
        open * 1.1,
        PETALS[(['white', 'gold', 'white'] as const)[i % 3]],
      );
  }
  const warm = 1 - grown;
  light.on.ball(FEET.x + 4, FEET.y - 1, 5 * warm + 1, 2.4 * warm + 0.5, [CORN[4]]);
  return { ground: pool(0.92, 0.25 + grown * 0.75, grown), body: front.on, glow: light.on };
}
