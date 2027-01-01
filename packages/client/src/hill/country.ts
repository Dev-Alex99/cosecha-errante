import { Container, type Sprite, type Texture } from 'pixi.js';
import type { ClipName } from '../art/atlas.ts';
import { RAMPS, type Color } from '../art/palette.ts';
import { blend } from '../render/shade.ts';
import type { Kit } from './kit.ts';

// The lands that the beast goes through, seen from beside it: from the sky to the grass in front of its feet. The scenes
// that are seen from there share it: the one that opens the game and those of its end.

export const tintOf = (color: Color): number => Number.parseInt(color.slice(1), 16);

/** From the line where it treads to where the land ends. */
const BEYOND = 26;
/** How far down its drawing goes, from where the beast treads. */
export const DEEP = 150 - BEYOND;
export const GROUND = 256,
  STRIP = 384,
  BANK = 512;

/** What shines low in the sky: where it is, and whether its disc is seen, or only its light. */
export interface Sun {
  x: number;
  y: number;
  tint: number;
  size: number;
  alpha: number;
  disc: boolean;
}

export interface Land {
  /** From the horizon up. */
  sky: readonly Color[];
  clouds: Color;
  ground: ClipName;
  /**
   * The column of its ground up to which it goes, and then those where it turns back, one way and the other. The last one
   * is where it starts again. What stands out in it does not come at the same distance each time, and with any turn it
   * melts into `under` before the line where it would be seen twice.
   */
  winds: readonly number[];
  /** Of one that goes back: the row where nothing of it is left but what is under it. Without it, its last one. */
  ends?: number;
  strip: ClipName;
  /** The one that stayed there, and where it is when the shot starts. */
  far: ClipName | null;
  at: number;
  /** Under all of it, for a screen that shows more. */
  under: Color;
  /** Over the beast, from the light that there is, over the land, and over the earth that its steps raise. */
  light: number;
  shade: number;
  dust: number;
  sun: Sun | null;
  /** The grass in which its feet are, and the hollow that it leaves where it has got up. */
  blades: boolean;
  scar: boolean;
}
const { linen, stream, blossom, locust, lava, basalt, ash, ice, snow, grass, stripe, tick } = RAMPS;
export const MORNING: Land = {
  sky: [linen[4], linen[4], blossom[3], locust[3], stream[2], stream[1]],
  clouds: blossom[4],
  ground: 'lawn.grass',
  winds: [GROUND],
  strip: 'grove.trees',
  far: null,
  at: 0,
  under: grass[0],
  light: 0xffffff,
  shade: 0xffffff,
  dust: 0xffffff,
  sun: { x: 372, y: -178, tint: tintOf(linen[4]), size: 6.4, alpha: 0.7, disc: true },
  blades: false,
  scar: true,
};
/** Further down, what stands out in the drawings (other nets of lava, other cracks) begins all in the same row. */
const ENDS = 90;
/** Their ground turns back where there is least to see: between two nets of lava, and far from the blue ice. */
export const LANDS = {
  forest: {
    ...MORNING,
    sky: [linen[4], ice[4], stream[3], stream[2], stream[1]],
    far: 'sleeper.wood',
    at: 545,
    sun: null,
    blades: true,
    scar: false,
  },
  fire: {
    sky: [lava[3], lava[2], lava[1], lava[0], RAMPS.heart[0], tick[1], basalt[1], basalt[0]],
    clouds: basalt[2],
    ground: 'floor.cinders',
    winds: [236, -20, 482, 216, 512],
    ends: ENDS,
    strip: 'strip.crags',
    far: 'sleeper.fire',
    at: 640,
    under: basalt[0],
    light: 0xffd2b8,
    shade: 0xffffff,
    dust: tintOf(ash[2]),
    sun: { x: 620, y: -BEYOND - 70, tint: tintOf(lava[2]), size: 4.4, alpha: 0.85, disc: false },
    blades: false,
    scar: false,
  },
  ice: {
    sky: [blossom[2], blossom[1], locust[2], locust[1], stripe[1], locust[0]],
    clouds: locust[2],
    ground: 'floor.drifts',
    winds: [180, 30, 446, 330, 768],
    ends: ENDS,
    strip: 'strip.firs',
    far: 'sleeper.ice',
    at: -420,
    under: snow[0],
    light: 0xc4cdf4,
    shade: 0xffffff,
    dust: tintOf(snow[4]),
    sun: null,
    blades: false,
    scar: false,
  },
} as const satisfies Record<string, Land>;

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
/** Pieces of ground that fit on the widest screen. */
const PIECES = 18;
/** For each of them, enough to go from one side of the screen to the other. */
const WEAVES = 5,
  WEAVE = 512;
/** How high the ground that melts into what is under it is: that of its pattern. */
const SINKS = 48;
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

/** One colour under the light of another. */
const under = (color: number, light: number): number => {
  const part = (shift: number): number =>
    Math.round((((color >> shift) & 255) * ((light >> shift) & 255)) / 255) << shift;
  return part(16) | part(8) | part(0);
};

/** The part of the world that is on the screen. */
export interface Window {
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** A unit takes less than a pixel: a pattern of points would come out uneven. */
  coarse: boolean;
}

/** From a column of the ground to another one, which is before it where the ground goes back. */
type Stretch = readonly [from: number, to: number];
/** Those of a ground that goes that way, each one inside its drawing. */
export function stretchesOf(winds: readonly number[]): Stretch[] {
  const all: Stretch[] = [];
  let at = 0;
  for (const stop of winds)
    while (at !== stop) {
      const goesOn = stop > at,
        tile = (goesOn ? Math.floor(at / GROUND) : Math.ceil(at / GROUND) - 1) * GROUND,
        to = goesOn ? Math.min(stop, tile + GROUND) : Math.max(stop, tile);
      all.push([at - tile, to - tile]);
      at = to;
    }
  return all;
}
/** One of them, where it goes, and what of it covers whatever is under it. */
interface Piece {
  whole: Texture;
  near: Texture;
  goesBack: boolean;
  x: number;
  wide: number;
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
  private readonly deep: Sprite;
  /** The ground that melts into what is under it. */
  private readonly sinks: Sprite[];
  /** All that takes the light of the land. */
  private readonly land: Sprite[][];
  /** Goes in front of everything. */
  readonly wipe = new Container();
  /** Its two edges, and what is between them. */
  private readonly shades: Sprite[];
  private pieces: readonly Piece[] = [];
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
    this.grounds = kit.many(PIECES, behind);
    this.scar = kit.sprite(behind);
    this.fronts = kit.many(PIECES, before);
    this.deeps = kit.many(PIECES, before);
    this.sinks = kit.many(WEAVES, before);
    this.blades = kit.many(9, before);
    this.deep = kit.sprite(before);
    this.land = [[this.far, this.scar], this.strips, this.grounds, this.fronts, this.deeps, this.blades];
    this.shades = kit.many(3, this.wipe);
    this.wipe.visible = false;
  }

  /** Its ground, cut by where it turns back. Nothing while its drawing is not here. */
  private cutUp({ ground, winds }: Land): Piece[] {
    const { kit } = this,
      whole = kit.frame(ground)?.texture;
    if (!whole) return [];
    const { height } = whole.frame;
    let x = 0;
    return stretchesOf(winds).map(([from, to]) => {
      const left = Math.min(from, to),
        wide = Math.abs(to - from),
        piece: Piece = {
          whole: kit.cut(whole, left, 0, wide, height),
          near: kit.cut(whole, left, BEYOND, wide, height - BEYOND),
          goesBack: to < from,
          x,
          wide,
        };
      x += wide;
      return piece;
    });
  }

  /** The ground: what is far, what is in front of the feet, and the same upside down if it is seen. */
  private lay(gone: number, { left, right, bottom }: Window, melts: boolean): void {
    const { pieces, grounds, fronts, deeps } = this,
      last = pieces.at(-1),
      round = last ? last.x + last.wide : Infinity,
      isDeep = bottom > DEEP && !melts;
    let used = 0;
    for (let from = Math.floor((left + gone) / round) * round - gone; last && from < right; from += round)
      for (const { whole, near, goesBack, x, wide } of pieces) {
        const at = Math.round(from + x);
        if (at + wide <= left || at >= right || used === PIECES) continue;
        this.put(grounds[used], whole, at, wide, goesBack).y = -BEYOND;
        this.put(fronts[used], near, at, wide, goesBack).y = 0;
        const s = this.put(deeps[used], near, at, wide, goesBack);
        s.y = DEEP * 2;
        s.scale.y = -1;
        s.visible = isDeep;
        used++;
      }
    for (const row of [grounds, fronts, deeps]) for (let i = used; i < PIECES; i++) row[i].visible = false;
  }
  private put(s: Sprite, texture: Texture, x: number, wide: number, goesBack: boolean): Sprite {
    s.visible = true;
    s.texture = texture;
    s.scale.x = goesBack ? -1 : 1;
    s.x = goesBack ? x + wide : x;
    return s;
  }

  /** From nothing to its colour, in those units over `y`. */
  private melt(all: Sprite[], clip: ClipName, high: number, y: number, { left, right, coarse }: Window): void {
    const { kit } = this,
      step = high / all.length;
    if (!coarse) kit.row(all, kit.frame(clip), WEAVE, y, 0, left, right);
    for (let i = 0; i < all.length; i++) {
      const s = all[i];
      s.alpha = coarse ? (i + 0.5) / all.length : 1;
      s.scale.set(coarse ? (right - left + 24) / 4 : 1, coarse ? step / 4 : 1);
      if (!coarse) continue;
      s.visible = true;
      s.texture = kit.assets.sprite('px');
      s.anchor.set(0);
      s.position.set(left - 12, y - high + i * step);
    }
  }

  /** How it is at that moment. `gone`: how much land the beast has left behind, and `here`, how much of it is of this one. */
  draw(land: Land, time: number, gone: number, here: number, window: Window): void {
    const { kit, sky, sun, clouds, far, deep, sinks } = this,
      { left, right, top, bottom } = window,
      melts = land.winds.length > 1,
      wide = right - left,
      horizon = -BEYOND;
    if (land !== this.shown) {
      this.shown = land;
      this.pieces = [];
      for (let i = 0; i < sky.length; i++) {
        sky[i].tint = skyAt(land, i);
        for (const s of this.melts[i]) s.tint = skyAt(land, Math.max(0, i - 1));
      }
      for (const s of clouds) s.tint = tintOf(land.clouds);
      for (const s of this.drifts) s.tint = tintOf(land.clouds);
      deep.tint = under(tintOf(land.under), land.shade);
      for (const row of this.land) for (const s of row) s.tint = land.shade;
      for (const s of sinks) s.tint = deep.tint;
    }
    let y = horizon + 2;
    for (let i = 0; i < sky.length; i++) {
      const [least, clip] = BANDS[i],
        high = i === sky.length - 1 ? Math.max(least, y - top + 4) : least;
      this.melt(this.melts[i], clip, least, y, window);
      sky[i].position.set(left - 12, y - high - 1);
      sky[i].scale.set((wide + 24) / 4, (high + 2) / 4);
      y -= high;
    }
    sun.visible = land.sun !== null;
    if (land.sun) {
      const { x, y: up, tint, size, alpha } = land.sun;
      sun.position.set(x, up);
      sun.tint = tint;
      sun.scale.set(size);
      sun.alpha = alpha;
    }
    kit.wear(this.disc, land.sun?.disc ? kit.frame('sun.disc') : null);
    this.disc.position.copyFrom(sun.position);
    kit.wear(this.scar, land.scar ? kit.frame('colossus.scar') : null);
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
    far.position.set(Math.round(land.at - here * 0.22), horizon + 3);
    kit.row(this.strips, kit.frame(land.strip), STRIP, horizon + 3, gone * 0.55, left, right);
    if (this.pieces.length === 0) this.pieces = this.cutUp(land);
    this.lay(gone, window, melts);
    // Its feet are in the grass.
    kit.row(this.blades, land.blades ? kit.frame('blades.row') : null, GROUND, 1, gone, left, right);
    const ends = melts ? (land.ends ?? DEEP) : DEEP * 2;
    if (melts) this.melt(sinks, 'weave.high', SINKS, ends, window);
    else for (const s of sinks) s.visible = false;
    deep.position.set(left - 12, ends);
    deep.scale.set((wide + 24) / 4, Math.max(1, bottom - ends + 12) / 4);
  }

  /**
   * Something dark that goes by right in front of whoever looks: behind it, one land takes the place of another. `at`: from
   * 1, when it comes in, to -1. It covers it all at 0.
   */
  cover(at: number, { left, right, top, bottom }: Window): void {
    const { kit, wipe } = this,
      w = right - left,
      h = bottom - top,
      trunk = kit.frame('pillar.trunk');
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
