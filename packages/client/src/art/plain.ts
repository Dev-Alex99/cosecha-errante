import type { Texture } from 'pixi.js';
import { NOTHING, onShelves, type ClipArt, type Frame } from './atlas.ts';
import written from './packed/outlines.json' with { type: 'json' };
import { INK, SHADOW, SIGNS } from './palette.ts';
import { canvas, type Img } from './paint.ts';
import { unrolled, type Outline } from './sheet.ts';
import { timelineOf } from './timeline.ts';

// How an entity looks before its drawings arrive. It has its own part of the code, the first that travels once it can be
// played: one more boss is one more silhouette, and nobody waits for them.

export type Outlines = Readonly<Record<string, Outline>>;
const USUAL = written as Outlines;
const unpacked = (outlines: Outlines) =>
  Object.entries(outlines).map(([entity, one]) => [entity, { ...one, rows: unrolled(one.rows) }] as const);

type Shape = Pick<Outline, 'body' | 'rows'>;

/** How it warns of a blow, whatever it is: low and wide, until the blow lands. */
const CROUCH = { width: 1.25, height: 0.6 };

/** The same feet in the same place. */
export function crouched({ body: [left, top, width, height], rows }: Shape): Shape {
  const wide = (n: number): number => Math.round(n * CROUCH.width),
    low = Math.round(height * CROUCH.height);
  const lines = Array.from({ length: low }, (_, y) => Math.floor(y / CROUCH.height) * 2);
  return {
    body: [wide(left), top + height - low, wide(width), low],
    rows: lines.flatMap((at) => [wide(rows[at]), wide(rows[at + 1])]),
  };
}

/** Whoever has no drawing yet: its silhouette, its colour and, if it is not a shot, the eyes. */
export function plainBody({ body: [, , width, height], rows }: Shape, color: string): Img {
  const [c, g] = canvas(width, height);
  const line = (y: number): [from: number, to: number] => {
    const [from = 0, size = 0] = y < 0 ? [] : rows.slice(y * 2, y * 2 + 2);
    return [from, from + size];
  };
  for (let y = 0; y < height; y++) {
    const near = [line(y - 1), line(y), line(y + 1)];
    const [from, to] = near[1];
    g.fillStyle = INK;
    g.fillRect(from, y, to - from, 1);
    // What has some of it on every side. The rest is the contour.
    const inside = Math.max(...near.map(([start]) => start), from + 1),
      end = Math.min(...near.map(([, stop]) => stop), to - 1);
    g.fillStyle = color;
    if (end > inside) g.fillRect(inside, y, end - inside, 1);
  }
  if (width < 20) return c;
  const y = Math.round(height * 0.35),
    [from, to] = line(y);
  g.fillStyle = SIGNS.eye;
  for (const x of [0.55, 0.75]) g.fillRect(Math.round(from + (to - from) * x), y, 2, 2);
  return c;
}

/** The shadow of whoever has no drawing yet. */
export function plainShadow(width: number, height: number): Img {
  const [c, g] = canvas(width, height);
  g.fillStyle = SHADOW;
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5 - height / 2) / (height / 2),
      half = Math.round((width / 2) * Math.sqrt(1 - v * v));
    g.fillRect(width / 2 - half, y, half * 2, 1);
  }
  return c;
}

/** One frame until the blow lands and another one from then on, however long the warning lasts. */
const BLOW = timelineOf({ ticks: [1, 1], loop: false, impact: 1 });

/** Whoever has not arrived yet, by the name of each of its clips. `cut` gives a picture as big as it is. */
export function plainOnes(
  cut: (entity: string, part: 'body' | 'crouch' | 'ground') => Texture,
  which = USUAL,
): Map<string, ClipArt> {
  return new Map(
    unpacked(which).flatMap(([entity, one]) => {
      const { body, ground, clips, blows } = one;
      const frame = (part: 'body' | 'crouch' | 'ground', [left, top, width, height]: readonly number[]): Frame => ({
        texture: cut(entity, part),
        ax: -left / width,
        ay: -top / height,
      });
      const still = frame('body', body),
        below = ground && frame('ground', ground);
      const posed = (...frames: Frame[]): Pick<ClipArt, 'layers' | 'height'> => ({
        layers: { body: frames, ...(below && { ground: frames.map(() => below) }) },
        height: -body[1],
      });
      const plain: ClipArt = { ...NOTHING, ...posed(still) };
      const blow: ClipArt = { timeline: BLOW, ...posed(frame('crouch', crouched(one).body), still) };
      const called = (names: readonly string[], art: ClipArt) =>
        names.map((name) => [`${entity}.${name}`, art] as const);
      return [...called(clips, plain), ...called(blows, blow)];
    }),
  );
}

/** Those of everybody, painted, or those that another part has brought. */
export function plainClips(which = USUAL): Map<string, ClipArt> {
  const images = new Map<string, Img>();
  for (const [entity, one] of unpacked(which)) {
    const { ground, color } = one;
    images.set(`${entity} body`, plainBody(one, color)).set(`${entity} crouch`, plainBody(crouched(one), color));
    if (ground) images.set(`${entity} ground`, plainShadow(ground[2], ground[3]));
  }
  const textures = onShelves(images);
  return plainOnes((entity, part) => textures.get(`${entity} ${part}`)!, which);
}
