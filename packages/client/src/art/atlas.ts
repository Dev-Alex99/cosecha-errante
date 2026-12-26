import { Rectangle, Texture, type TextureSource } from 'pixi.js';
import { ground, head, hide, shell } from './beast.ts';
import type { LayerName } from './drawing.ts';
import { DIGITS, DRAWINGS, PLAYER_COLORS, PLAYER_SHADES, type Drawing } from './drawings.ts';
import packed from './packed/common.json' with { type: 'json' };
import { canvas, paint, radial, type Img } from './paint.ts';
import { timelineOf, type Timeline } from './timeline.ts';

/** Those of drawings/. A new one appears here once `pnpm arte` has packed it. */
export type ClipName = keyof typeof packed.clips;

/** Those drawn by hand, and those that code makes below. */
export type SpriteName =
  | Exclude<keyof typeof DRAWINGS, 'player'>
  | 'soilWet'
  | 'px'
  | 'head'
  | 'glow'
  | 'shadow'
  | 'ring'
  | `player${number}`
  | `d${number}`;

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
  /** Of a clip, how it starts. */
  sprite(name: SpriteName | ClipName): Texture;
  image(name: SpriteName | ClipName): HTMLCanvasElement;
  clip(name: ClipName): ClipArt;
  shell: Texture;
  leg: Texture;
  ground: Texture;
}

function texture(c: HTMLCanvasElement | HTMLImageElement): Texture {
  const t = Texture.from(c);
  t.source.scaleMode = 'nearest';
  return t;
}

interface PackedClip {
  ticks: readonly number[];
  loop: boolean;
  impact: number | null;
  layers: Partial<Record<LayerName, readonly number[]>>;
}
const CLIPS: readonly (readonly [string, PackedClip])[] = Object.entries(packed.clips);
const entityOf = (clip: string): string => clip.split('.')[0];

/** The picture with the frames of every clip did not arrive. */
export class MissingArt extends Error {}

export async function loadSheet(): Promise<HTMLImageElement> {
  const sheet = new Image();
  sheet.src = new URL('./packed/common.webp', import.meta.url).href;
  try {
    await sheet.decode();
  } catch (cause) {
    throw new MissingArt('the atlas did not load', { cause });
  }
  return sheet;
}

/** Every clip, cut from the picture that `source` holds. */
export function clipsOf(source: TextureSource): Map<string, ClipArt> {
  const frames = packed.frames.map(([x, y, width, height, left, top]): Frame => ({
    texture: new Texture({ source, frame: new Rectangle(x, y, width, height) }),
    ax: -left / width,
    ay: -top / height,
  }));
  const heights = new Map<string, number>();
  for (const [name, { loop, layers }] of CLIPS) {
    if (!loop) continue;
    const tops = (layers.body ?? []).map((n) => (n < 0 ? 0 : -packed.frames[n][5]));
    heights.set(entityOf(name), Math.max(heights.get(entityOf(name)) ?? 0, ...tops));
  }
  return new Map(
    CLIPS.map(([name, clip]) => [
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

/** The first thing that is seen of a clip, for icons. */
const firstOf = ({ layers }: ClipArt): Texture =>
  (layers.body ?? layers.glow ?? layers.ground)!.find((f) => f)!.texture;

function cut(sheet: HTMLImageElement, { frame }: Texture): HTMLCanvasElement {
  const { x, y, width, height } = frame;
  const [c, g] = canvas(width, height);
  g.drawImage(sheet, x, y, width, height, 0, 0, width, height);
  return c;
}

/**
 * What nobody has drawn yet frame by frame is painted here when the game starts, in an atlas of its own. The graphics
 * card takes both at once, so almost every entity still goes in a single batch.
 */
export function buildAssets(sheet: HTMLImageElement): Assets {
  const clips = clipsOf(texture(sheet).source);
  const images = new Map<string, Img>();
  for (const [name, art] of Object.entries<Drawing>(DRAWINGS)) if (name !== 'player') images.set(name, paint(art));
  PLAYER_COLORS.forEach((c, i) => images.set(`player${i}`, paint(DRAWINGS.player, { c, C: PLAYER_SHADES[i] })));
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
  images.set('soilWet', paint(DRAWINGS.soilDry, { d: '#553428', D: '#3c2420', n: '#6b4433' }));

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
  const [sh, sg] = canvas(20, 9);
  sg.fillStyle = '#150f1f';
  sg.beginPath();
  sg.ellipse(10, 4.5, 9.5, 4, 0, 0, 7);
  sg.fill();
  images.set('shadow', sh);
  const [ring, rg] = canvas(100, 100);
  rg.strokeStyle = '#fff';
  rg.lineWidth = 3;
  rg.beginPath();
  rg.arc(50, 50, 48, 0, 7);
  rg.stroke();
  images.set('ring', ring);

  // Empaquetado por estantes en un atlas de 512x512.
  const [atlas, g] = canvas(512, 512);
  const frames = new Map<string, Rectangle>();
  let x = 1,
    y = 1,
    row = 0;
  for (const [name, img] of [...images].sort((a, b) => b[1].height - a[1].height)) {
    if (x + img.width + 1 > 512) {
      x = 1;
      y += row + 1;
      row = 0;
    }
    if (y + img.height > 512) throw new Error('El atlas se quedó pequeño');
    g.drawImage(img, x, y);
    frames.set(name, new Rectangle(x, y, img.width, img.height));
    x += img.width + 1;
    row = Math.max(row, img.height);
  }
  const { source } = texture(atlas);
  const textures = new Map([...frames].map(([n, frame]) => [n, new Texture({ source, frame })]));

  textures.set('head', texture(head()));
  for (const [name, art] of clips) textures.set(name, firstOf(art));

  return {
    sprite: (n) => {
      const t = textures.get(n);
      if (!t) throw new Error(`Falta el sprite ${n}`);
      return t;
    },
    image: (n) => images.get(n) ?? cut(sheet, textures.get(n)!),
    clip: (n) => clips.get(n)!,
    shell: texture(shell()),
    leg: texture(hide(92, 74)),
    ground: texture(ground()),
  };
}
