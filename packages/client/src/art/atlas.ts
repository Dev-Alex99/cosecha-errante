import { Rectangle, Texture, type TextureSource } from 'pixi.js';
import type { Stamp } from './biomes/country.ts';
import type { LayerName } from './drawing.ts';
import { DIGITS, DRAWINGS, type Drawing } from './drawings.ts';
import {
  ground,
  leg,
  LIP,
  ROOTS,
  scattered,
  shade,
  shell,
  SHELL_H,
  SHELL_W,
  tail,
  trails,
  UNDERGROWTH,
} from './land.ts';
import type { ClipName, Pack, StartClip } from './packs.ts';
import written from './packed/outlines.json' with { type: 'json' };
import { canvas, onCanvas, paint, radial, type Img } from './paint.ts';
import { crouched, plainBody, plainShadow } from './plain.ts';
import { lengthen, unrolled, type Outline, type Written } from './sheet.ts';
import { timelineOf, type Timeline } from './timeline.ts';

export type { ClipName, StartClip } from './packs.ts';

const OUTLINES = Object.entries<Outline>(written).map(
  ([entity, one]) => [entity, { ...one, rows: unrolled(one.rows) }] as const,
);

/** Those drawn by hand, and those that code makes below. */
export type SpriteName = keyof typeof DRAWINGS | 'px' | 'glow' | 'ring' | `d${number}`;

/** Part of the atlas, held by the point where whoever is drawn stands: a fraction of its size, as anchors are. */
export interface Frame {
  texture: Texture;
  ax: number;
  ay: number;
}

export interface ClipArt {
  timeline: Timeline;
  /** One for each moment of the timeline. Null where there is nothing to see. */
  layers: Readonly<Partial<Record<LayerName, readonly (Frame | null)[]>>>;
  /** From the feet to the top of its entity when it is not doing anything special. */
  height: number;
}

export interface Assets {
  /** One more pack is here. Returns what the graphics card needs of it. */
  add(pack: Pack): TextureSource;
  /** Its drawings are no longer needed. Nothing that is on the screen may be one of them. */
  drop(source: TextureSource): void;
  /** Of a clip, how it starts. Nothing if it has not arrived. */
  sprite(name: SpriteName | ClipName): Texture;
  /** For the interface. Null for a clip whose pack has not arrived. */
  image(name: SpriteName | ClipName): HTMLCanvasElement | null;
  /** The pixels of each frame of a clip that has arrived, for whoever puts them in a picture. */
  stamps(name: ClipName): Stamp[];
  /**
   * Of whoever has not arrived, a plain shape or nothing at all, not even a layer: ask for it again in each frame, and its
   * drawing takes its place.
   */
  clip(name: ClipName): ClipArt;
  shell: Texture;
  /** What it takes the light from. */
  shade: Texture;
  leg: Texture;
  tail: Texture;
  ground: Texture;
  /** The path to each bed that opens with the team, as it is trodden, and its corner. */
  trails: readonly { x: number; y: number; steps: readonly Texture[] }[];
}

function texture(c: HTMLCanvasElement | HTMLImageElement): Texture {
  const t = Texture.from(c);
  t.source.scaleMode = 'nearest';
  // Otherwise Pixi lets go of what is not seen for a minute, and the next wasp would have to be sent again.
  t.source.autoGarbageCollect = false;
  return t;
}

const entityOf = (clip: string): string => clip.split('.')[0];

/**
 * How far inside its place each frame starts, in pixels of the atlas. When the scale is not a whole number, the screen can
 * look exactly at the edge between two pixels of a drawing: without this, the last decimal of its place would decide
 * which one is seen. See also `crisp`.
 */
const INSIDE = 1 / 1024;

/** Every clip of a pack, cut from the picture that `source` holds. */
export function clipsOf(source: TextureSource, written: Written): Map<string, ClipArt> {
  const { frames: places, clips } = lengthen(written);
  const all = Object.entries(clips);
  const frames = places.map(([x, y, width, height, left, top]): Frame => ({
    texture: new Texture({ source, frame: new Rectangle(x + INSIDE, y + INSIDE, width, height) }),
    ax: -left / width,
    ay: -top / height,
  }));
  const heights = new Map<string, number>();
  for (const [name, { loop, layers }] of all) {
    if (!loop) continue;
    const tops = (layers.body ?? []).map((n) => (n < 0 ? 0 : -places[n][5]));
    heights.set(entityOf(name), Math.max(heights.get(entityOf(name)) ?? 0, ...tops));
  }
  return new Map(
    all.map(([name, clip]) => [
      name,
      {
        timeline: timelineOf(clip),
        layers: Object.fromEntries(
          Object.entries(clip.layers).map(([layer, list]) => [layer, list.map((n) => (n < 0 ? null : frames[n]))]),
        ),
        height: heights.get(entityOf(name)) ?? 0,
      },
    ]),
  );
}

/** Until its pack arrives: over as soon as it starts, and nothing to see. */
const NOTHING: ClipArt = {
  timeline: timelineOf({ ticks: [0], loop: false, impact: null }),
  layers: {},
  height: 0,
};

/** One frame until the blow lands and another one from then on, however long the warning lasts. */
const BLOW = timelineOf({ ticks: [1, 1], loop: false, impact: 1 });

/** Whoever has not arrived yet, by the name of each of its clips. `cut` gives a picture as big as it is. */
export function plainOnes(cut: (entity: string, part: 'body' | 'crouch' | 'ground') => Texture): Map<string, ClipArt> {
  return new Map(
    OUTLINES.flatMap(([entity, one]) => {
      const { body, ground, clips, blows } = one;
      const frame = (part: 'body' | 'crouch' | 'ground', [left, top, width, height]: readonly number[]): Frame => ({
        texture: cut(entity, part),
        ax: -left / width,
        ay: -top / height,
      });
      const still = frame('body', body),
        below = ground && frame('ground', ground);
      const height = -body[1];
      const plain: ClipArt = { ...NOTHING, layers: { body: [still], ...(below && { ground: [below] }) }, height };
      const warning = frame('crouch', crouched(one).body);
      const blow: ClipArt = {
        timeline: BLOW,
        layers: { body: [warning, still], ...(below && { ground: [below, below] }) },
        height,
      };
      return clips.map((clip) => [`${entity}.${clip}`, blows.includes(clip) ? blow : plain] as const);
    }),
  );
}

/** The first thing that is seen of a clip, for icons. */
const firstOf = ({ layers }: ClipArt): Texture =>
  (layers.body ?? layers.glow ?? layers.ground)?.find((f) => f)?.texture ?? Texture.EMPTY;

/** Its place in the picture, in whole pixels. */
const placeOf = ({ frame: { x, y, width, height } }: Texture) => [x - INSIDE, y - INSIDE, width, height] as const;

/** What can be kept from the start and never fails: the pictures of a layer, only of the pack that is always here. */
export function framesOf(assets: Pick<Assets, 'clip'>, name: StartClip, layer: LayerName): readonly Frame[] {
  const frames = assets.clip(name).layers[layer]?.filter((frame) => frame !== null);
  if (!frames?.length) throw new Error(`${name} has nothing in ${layer}`);
  return frames;
}

function cut(sheet: HTMLImageElement, from: Texture, how?: CanvasRenderingContext2DSettings): HTMLCanvasElement {
  const [x, y, width, height] = placeOf(from);
  const [c, g] = canvas(width, height, how);
  g.drawImage(sheet, x, y, width, height, 0, 0, width, height);
  return c;
}

function stampOf(sheet: HTMLImageElement, { texture: from, ax, ay }: Frame): Stamp {
  const { width, height } = from.frame;
  const picture = cut(sheet, from, { willReadFrequently: true });
  const { data } = picture.getContext('2d')!.getImageData(0, 0, width, height);
  return { picture: { width, height, data }, left: -ax * width, top: -ay * height };
}

/** The shell with what grows on it, so that none of it costs anything in each frame. */
function planted(sheet: HTMLImageElement, assets: Pick<Assets, 'clip'>): HTMLCanvasElement {
  const picture = onCanvas(shell());
  const g = picture.getContext('2d')!;
  const stamp = (name: StartClip, pick: number, x: number, y: number): void => {
    const frames = framesOf(assets, name, 'body');
    const { texture: from, ax, ay } = frames[Math.floor(pick * frames.length)];
    const [left, top, width, height] = placeOf(from);
    const [toX, toY] = [Math.round(x - ax * width), Math.round(y - ay * height)];
    g.drawImage(sheet, left, top, width, height, SHELL_W / 2 + toX, (SHELL_H - LIP) / 2 + toY, width, height);
  };
  stamp(ROOTS, 0, 0, 6);
  for (const { x, y, pick } of scattered()) {
    let left = pick * 10;
    for (const [name, many] of UNDERGROWTH) {
      if (left < many) {
        stamp(name, left / many, x, y);
        break;
      }
      left -= many;
    }
  }
  return picture;
}

/**
 * What nobody has drawn yet frame by frame is painted here when the game starts, in an atlas of its own. The graphics
 * card takes both at once, so almost every entity still goes in a single batch.
 */
export function buildAssets(first: Pack): Assets {
  const images = new Map<string, Img>();
  for (const [name, art] of Object.entries<Drawing>(DRAWINGS)) images.set(name, paint(art));
  DIGITS.forEach((d, i) =>
    images.set(
      `d${i}`,
      paint({
        rows: [0, 3, 6, 9, 12].map((o) =>
          d
            .slice(o, o + 3)
            .replaceAll('0', '.')
            .replaceAll('1', 'w'),
        ),
      }),
    ),
  );

  const [px, pg] = canvas(4, 4);
  pg.fillStyle = '#fff';
  pg.fillRect(0, 0, 4, 4);
  images.set('px', px);
  images.set(
    'glow',
    radial(128, [
      [0, 'rgba(255,255,255,.9)'],
      [0.35, 'rgba(255,255,255,.35)'],
      [1, 'rgba(255,255,255,0)'],
    ]),
  );
  const [ring, rg] = canvas(100, 100);
  rg.strokeStyle = '#fff';
  rg.lineWidth = 3;
  rg.beginPath();
  rg.arc(50, 50, 48, 0, 7);
  rg.stroke();
  images.set('ring', ring);
  const tallest = [...images].toSorted((a, b) => b[1].height - a[1].height);
  // At the end, so that one more of them moves nothing of the rest.
  const plain: typeof tallest = [];
  for (const [entity, one] of OUTLINES) {
    const { ground, color } = one;
    plain.push([`${entity} body`, plainBody(one, color)], [`${entity} crouch`, plainBody(crouched(one), color)]);
    if (ground) plain.push([`${entity} ground`, plainShadow(ground[2], ground[3])]);
  }
  tallest.push(...plain.toSorted((a, b) => b[1].height - a[1].height));

  // On shelves of 512 pixels. It is as tall as what is on them, and never less than it has always been.
  const SIDE = 512;
  const frames = new Map<string, Rectangle>();
  let x = 1,
    y = 1,
    row = 0;
  for (const [name, { width, height }] of tallest) {
    if (x + width + 1 > SIDE) {
      x = 1;
      y += row + 1;
      row = 0;
    }
    frames.set(name, new Rectangle(x, y, width, height));
    x += width + 1;
    row = Math.max(row, height);
  }
  const [atlas, g] = canvas(SIDE, Math.max(SIDE, y + row + 1));
  for (const [name, img] of tallest) {
    const { x: left, y: top } = frames.get(name) as Rectangle;
    g.drawImage(img, left, top);
  }
  const { source } = texture(atlas);
  const textures = new Map([...frames].map(([n, frame]) => [n, new Texture({ source, frame })]));

  /** The picture that each clip is cut from. */
  const sheets = new Map<string, HTMLImageElement>();
  const clips = plainOnes((entity, part) => textures.get(`${entity} ${part}`)!);
  const add = ({ sheet, written }: Pack): TextureSource => {
    const { source: from } = texture(sheet);
    for (const [name, art] of clipsOf(from, written)) {
      clips.set(name, art);
      sheets.set(name, sheet);
      textures.set(name, firstOf(art));
    }
    return from;
  };
  add(first);
  const clip = (name: ClipName): ClipArt => clips.get(name) ?? NOTHING;
  const drop = (gone: TextureSource): void => {
    for (const [name, { layers }] of clips) {
      if (!Object.values(layers).some((frames) => frames.some((frame) => frame?.texture.source === gone))) continue;
      for (const all of [clips, sheets, textures]) all.delete(name);
    }
    gone.destroy();
  };

  return {
    add,
    drop,
    sprite: (n) => textures.get(n) ?? Texture.EMPTY,
    image(name) {
      const sheet = sheets.get(name);
      return images.get(name) ?? (sheet ? cut(sheet, textures.get(name)!) : null);
    },
    stamps(name) {
      const sheet = sheets.get(name);
      return sheet ? (clips.get(name)!.layers.body ?? []).flatMap((frame) => (frame ? stampOf(sheet, frame) : [])) : [];
    },
    clip,
    shell: texture(planted(first.sheet, { clip })),
    shade: texture(onCanvas(shade())),
    leg: texture(onCanvas(leg())),
    tail: texture(onCanvas(tail())),
    ground: texture(onCanvas(ground())),
    trails: trails().map(({ x, y, steps }) => ({ x, y, steps: steps.map((step) => texture(onCanvas(step))) })),
  };
}
