import { Container, type Sprite, type Texture } from 'pixi.js';
import type { ClipName } from '../art/atlas.ts';
import { RAMPS, type Color } from '../art/palette.ts';
import { blend } from '../render/shade.ts';
import type { Kit } from './kit.ts';
import { SPEED } from './poise.ts';
import { CUTS, type Shot } from './script.ts';

// The lands that the beast goes through, seen from beside it: from the sky to the grass in front of its feet.

const tintOf = (color: Color): number => Number.parseInt(color.slice(1), 16);

/** From the line where it treads to where the land ends. */
const BEYOND = 26;
/** How far down its drawing goes, from where the beast treads. */
export const DEEP = 150 - BEYOND;
export const GROUND = 256,
  STRIP = 384,
  BANK = 512;

export interface Land {
  /** From the horizon up. */
  sky: readonly Color[];
  clouds: Color;
  ground: ClipName;
  strip: ClipName;
  /** The one that stayed there, and where it is when the shot starts. */
  far: ClipName | null;
  at: number;
  /** Under all of it, for a screen that shows more. */
  under: Color;
  /** Over the beast, from the light that there is, and over the earth that its steps raise. */
  light: number;
  dust: number;
}
const { linen, stream, blossom, locust, lava, basalt, ash, ice, snow, grass, stripe, tick } = RAMPS;
export const MORNING: Land = {
  sky: [linen[4], linen[4], blossom[3], locust[3], stream[2], stream[1]],
  clouds: blossom[4],
  ground: 'lawn.grass',
  strip: 'grove.trees',
  far: null,
  at: 0,
  under: grass[0],
  light: 0xffffff,
  dust: 0xffffff,
};
const LANDS = {
  forest: {
    ...MORNING,
    sky: [linen[4], ice[4], stream[3], stream[2], stream[1]],
    far: 'sleeper.wood',
    at: 545,
  },
  fire: {
    sky: [lava[3], lava[2], lava[1], lava[0], RAMPS.heart[0], tick[1], basalt[1], basalt[0]],
    clouds: basalt[2],
    ground: 'floor.cinders',
    strip: 'strip.crags',
    far: 'sleeper.fire',
    at: 640,
    under: basalt[0],
    light: 0xffd2b8,
    dust: tintOf(ash[2]),
  },
  ice: {
    sky: [blossom[2], blossom[1], locust[2], locust[1], stripe[1], locust[0]],
    clouds: locust[2],
    ground: 'floor.drifts',
    strip: 'strip.firs',
    far: 'sleeper.ice',
    at: -420,
    under: snow[0],
    light: 0xc4cdf4,
    dust: tintOf(snow[4]),
  },
} as const satisfies Record<string, Land>;
export const landOf = (shot: Shot): Land =>
  shot === 'fire' || shot === 'ice' || shot === 'forest' ? LANDS[shot] : MORNING;

/** How high each band of a sky is, from the horizon up, and what melts it into the one under it. The last one goes on. */
const BANDS: readonly (readonly [high: number, melts: ClipName])[] = [
  [12, 'weave.low'],
  [12, 'weave.low'],
  [24, 'weave.middle'],
  [24, 'weave.middle'],
  [24, 'weave.middle'],
  [24, 'weave.middle'],
  [48, 'weave.high'],
  [48, 'weave.high'],
  [48, 'weave.high'],
  [48, 'weave.high'],
  [48, 'weave.high'],
];
/** For each of them, enough to go from one side of the screen to the other. */
const WEAVES = 5,
  WEAVE = 512;
/** Those that go by alone: where, how high over the horizon, and how fast. */
const DRIFTS = [
  { x: -330, up: 196, clip: 'clouds.long', pace: 5 },
  { x: -40, up: 262, clip: 'clouds.small', pace: 3 },
  { x: 190, up: 150, clip: 'clouds.small', pace: 6 },
  { x: 620, up: 226, clip: 'clouds.long', pace: 4 },
  { x: 880, up: 160, clip: 'clouds.small', pace: 6 },
] as const satisfies readonly { clip: ClipName; [key: string]: unknown }[];
/** They come back on the other side after so much sky. */
const AROUND = 1500;

/** The colours of its sky, and between two of them one that is half of each. */
const skyAt = ({ sky }: Land, band: number): number => {
  const at = (band / (BANDS.length - 1)) * (sky.length - 1),
    from = Math.floor(at);
  return blend(tintOf(sky[from]), tintOf(sky[Math.min(from + 1, sky.length - 1)]), at - from);
};

/** The part of the world that is on the screen. */
export interface Window {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export class Country {
  private readonly sky: Sprite[];
  private readonly melts: Sprite[][];
  private readonly drifts: Sprite[];
  private readonly sun: Sprite;
  private readonly disc: Sprite;
  private readonly scar: Sprite;
  private readonly clouds: Sprite[];
  private readonly far: Sprite;
  private readonly strips: Sprite[];
  private readonly grounds: Sprite[];
  private readonly fronts: Sprite[];
  private readonly blades: Sprite[];
  /** The same ground upside down, under itself, so that nothing breaks between the two. */
  private readonly deeps: Sprite[];
  private readonly under: Sprite;
  /** Goes in front of everything. */
  readonly wipe = new Container();
  /** Its two edges, and what is between them. */
  private readonly shades: Sprite[];
  private readonly fields = new Map<Texture, Texture>();
  private shown: Land | null = null;
  private readonly kit: Kit;

  /** What is behind the beast goes in `behind`, and what covers its feet, in `before`. */
  constructor(kit: Kit, behind: Container, before: Container) {
    this.kit = kit;
    // The lower ones go over the ones above, or between two of them there would be a line.
    this.sky = kit.many(BANDS.length, behind).reverse();
    this.melts = BANDS.map(() => kit.many(WEAVES, behind));
    this.sun = kit.sprite(behind, kit.assets.sprite('glow'));
    this.sun.anchor.set(0.5);
    this.sun.roundPixels = false;
    this.disc = kit.sprite(behind);
    this.drifts = kit.many(DRIFTS.length, behind);
    this.clouds = kit.many(6, behind);
    this.far = kit.sprite(behind);
    this.strips = kit.many(7, behind);
    this.grounds = kit.many(9, behind);
    this.scar = kit.sprite(behind);
    this.fronts = kit.many(9, before);
    this.deeps = kit.many(9, before);
    for (const s of this.deeps) s.scale.y = -1;
    this.blades = kit.many(9, before);
    this.under = kit.sprite(before);
    this.shades = kit.many(3, this.wipe);
  }

  /** The part of the ground that covers whatever is under it. */
  private nearOf(ground: Texture): Texture {
    const known = this.fields.get(ground);
    if (known) return known;
    const { width, height } = ground.frame,
      made = this.kit.cut(ground, 0, BEYOND, width, height - BEYOND);
    this.fields.set(ground, made);
    return made;
  }

  /** How it is at that moment. `gone`: how much of it the beast has left behind. */
  draw(land: Land, time: number, gone: number, { left, right, top, bottom }: Window): void {
    const { kit, sky, sun, clouds, far, under } = this,
      wide = right - left,
      horizon = -BEYOND;
    if (land !== this.shown) {
      this.shown = land;
      for (let i = 0; i < sky.length; i++) {
        sky[i].tint = skyAt(land, i);
        for (const s of this.melts[i]) s.tint = skyAt(land, Math.max(0, i - 1));
      }
      for (const s of clouds) s.tint = tintOf(land.clouds);
      for (const s of this.drifts) s.tint = tintOf(land.clouds);
      under.tint = tintOf(land.under);
    }
    let y = horizon + 2;
    for (let i = 0; i < sky.length; i++) {
      const [least, melts] = BANDS[i],
        high = i === sky.length - 1 ? Math.max(least, y - top + 4) : least;
      kit.row(this.melts[i], kit.frame(melts), WEAVE, y, 0, left, right);
      sky[i].position.set(left - 12, y - high - 1);
      sky[i].scale.set((wide + 24) / 4, (high + 2) / 4);
      y -= high;
    }
    sun.visible = land === MORNING || land === LANDS.fire;
    const dawns = land === MORNING;
    sun.position.set(dawns ? 372 : 620, dawns ? -178 : horizon - 70);
    sun.tint = dawns ? tintOf(linen[4]) : tintOf(lava[2]);
    sun.scale.set(dawns ? 6.4 : 4.4);
    sun.alpha = dawns ? 0.7 : 0.85;
    kit.wear(this.disc, dawns ? kit.frame('sun.disc') : null);
    this.disc.position.copyFrom(sun.position);
    kit.wear(this.scar, dawns ? kit.frame('colossus.scar') : null);
    const bank = kit.frame('clouds.bank');
    kit.row(clouds, bank, BANK, horizon - 26, gone * 0.04 + time * 2 + 130, left, right);
    for (let i = 0; i < DRIFTS.length; i++) {
      const { x, up, clip, pace } = DRIFTS[i],
        s = this.drifts[i];
      kit.wear(s, kit.frame(clip));
      s.position.set(
        Math.round(((x + 700 + time * pace - gone * 0.03 + AROUND * 9) % AROUND) - 700 - WEAVE / 2),
        horizon - up,
      );
    }
    kit.wear(far, land.far && kit.frame(land.far));
    far.position.set(Math.round(land.at - (gone - this.since(land)) * 0.22), horizon + 3);
    kit.row(this.strips, kit.frame(land.strip), STRIP, horizon + 3, gone * 0.55, left, right);
    const ground = kit.frame(land.ground);
    kit.row(this.grounds, ground, GROUND, horizon, gone, left, right);
    kit.row(this.fronts, ground, GROUND, 0, gone, left, right);
    kit.row(this.deeps, bottom > DEEP ? ground : null, GROUND, DEEP * 2, gone, left, right);
    for (const row of [this.fronts, this.deeps])
      for (const s of row)
        if (s.visible) {
          s.texture = this.nearOf(s.texture);
          s.anchor.set(0);
        }
    // Its feet are in the grass.
    kit.row(this.blades, land === LANDS.forest ? kit.frame('blades.row') : null, GROUND, 1, gone, left, right);
    under.position.set(left - 12, DEEP * 2);
    under.scale.set((wide + 24) / 4, Math.max(1, bottom - DEEP * 2 + 12) / 4);
  }
  /** How much land had gone by when that one started. */
  private since(land: Land): number {
    const from = land === LANDS.fire ? CUTS.fire : land === LANDS.ice ? CUTS.ice : CUTS.forest;
    return (from - CUTS.forest) * SPEED + 40;
  }

  /** Something dark that goes by right in front of whoever looks: behind it, one land takes the place of another. */
  cover(time: number, { left, right, top, bottom }: Window): void {
    const { kit, wipe } = this,
      w = right - left,
      h = bottom - top,
      cut = time < (CUTS.fire + CUTS.ice) / 2 ? CUTS.fire : CUTS.ice,
      trunk = kit.frame('pillar.trunk');
    const at = (cut - time) / 0.2;
    wipe.visible = trunk !== null && Math.abs(at) < 1;
    if (!wipe.visible) return;
    const tall = Math.max(1, h / 400),
      half = w / 2 + 40,
      x = (left + right) / 2 + at * (w + 200),
      middle = this.shades[2];
    for (let i = 0; i < 2; i++) {
      const s = this.shades[i];
      kit.wear(s, trunk);
      s.scale.set(1, tall);
      s.position.set(Math.round(x + (i ? half : -half)), bottom + 20 * tall);
    }
    middle.tint = tintOf(stripe[0]);
    middle.position.set(x - half, top - 4);
    middle.scale.set(half / 2, (h + 8) / 4);
  }
}
