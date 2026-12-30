import type { RosterEntry, Snapshot } from '@ce/shared';
import type { Assets, ClipName } from '../art/atlas.ts';
import type { View } from '../render/view.ts';

// Prototype of the interface (#149). What both styles share. It is not for `main`.

/** All that the interface can say of the game at this moment. */
export interface Told {
  s: Snapshot;
  me: number;
  crop: number;
  hint: string;
  alarm: string;
  tight: boolean;
  dusk: number;
  arrives: boolean;
}
export interface Ending {
  won: boolean;
  log: Journal;
  roster: readonly RosterEntry[];
  me: number;
}
export interface Day {
  biome: number;
  harvested: number;
  restless: number;
  awakened: number;
  fired: number;
  fed: number;
  killed: number;
  nests: number;
  /** Whether its night went by. */
  survived: boolean;
}
export interface Journal {
  days: Day[];
  sap: number;
  by: Map<number, Record<'fed' | 'raised' | 'watered' | 'plucked' | 'fired' | 'planted' | 'harvested', number>>;
}

/** A way of dressing the game: each style is one. */
export interface Skin {
  /** Each frame of the page, whatever is on it. */
  frame(dt: number): void;
  tell(told: Told): void;
  team(players: readonly RosterEntry[], me: number): void;
  /** Large letters. */
  say(text: string, seconds: number, tip: boolean): void;
  hush(): void;
  menu(open: boolean): void;
  lobby(open: boolean, code: string, roster: readonly RosterEntry[], me: number): void;
  /** The game starts: from the whole beast to whoever plays. */
  dive(): void;
  sap(sap: number, next: number | undefined, waiting: number, taken: readonly ClipName[]): void;
  cards(open: boolean): void;
  end(ending: Ending | null): void;
  /** Of a scene. */
  caption(text: string): void;
  title(show: boolean): void;
}

export type Img = HTMLCanvasElement;
export function sheet(w: number, h: number): [Img, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const g = c.getContext('2d', { willReadFrequently: false })!;
  g.imageSmoothingEnabled = false;
  return [c, g];
}

/** One moment of a clip, with the layers asked for, as small as it fits. */
export function picture(
  assets: Assets,
  clip: ClipName,
  frame = 0,
  layers: readonly ('ground' | 'legs' | 'body' | 'team' | 'mark' | 'glow')[] = ['body', 'glow'],
  tint?: string,
): Img | null {
  const art = assets.clip(clip);
  let left = 1e4,
    top = 1e4,
    right = -1e4,
    bottom = -1e4;
  const parts: {
    from: CanvasImageSource;
    x: number;
    y: number;
    w: number;
    h: number;
    dx: number;
    dy: number;
    team: boolean;
  }[] = [];
  for (const layer of layers) {
    const list = (art.layers as Partial<Record<string, readonly (import('../art/atlas.ts').Frame | null)[]>>)[layer];
    const one = list?.[frame % list.length];
    if (!one) continue;
    const { texture, ax, ay } = one,
      { x, y, width, height } = texture.frame;
    const dx = Math.round(-ax * width),
      dy = Math.round(-ay * height);
    parts.push({
      from: texture.source.resource as HTMLImageElement,
      x: Math.floor(x),
      y: Math.floor(y),
      w: width,
      h: height,
      dx,
      dy,
      team: layer === 'team',
    });
    left = Math.min(left, dx);
    top = Math.min(top, dy);
    right = Math.max(right, dx + width);
    bottom = Math.max(bottom, dy + height);
  }
  if (parts.length === 0) return null;
  const [c, g] = sheet(right - left, bottom - top);
  for (const p of parts) {
    if (p.team && tint) {
      const [t, tg] = sheet(p.w, p.h);
      tg.drawImage(p.from, p.x, p.y, p.w, p.h, 0, 0, p.w, p.h);
      tg.globalCompositeOperation = 'multiply';
      tg.fillStyle = tint;
      tg.fillRect(0, 0, p.w, p.h);
      tg.globalCompositeOperation = 'destination-in';
      tg.drawImage(p.from, p.x, p.y, p.w, p.h, 0, 0, p.w, p.h);
      g.drawImage(t, p.dx - left, p.dy - top);
    } else g.drawImage(p.from, p.x, p.y, p.w, p.h, p.dx - left, p.dy - top, p.w, p.h);
  }
  return c;
}

/** A number between 0 and 1 that is always the same for the same place. */
export function dice(i: number, j = 0, k = 0): number {
  let n = Math.imul(i + 1, 374761393) + Math.imul(j + 7, 668265263) + Math.imul(k + 3, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
export const clamp = (n: number, a = 0, b = 1): number => Math.max(a, Math.min(b, n));
export const ease = (t: number): number => 1 - (1 - clamp(t)) ** 3;
export const smooth = (t: number): number => {
  const n = clamp(t);
  return n * n * (3 - 2 * n);
};
export const calm = matchMedia('(prefers-reduced-motion: reduce)');
export type Make = (view: View) => Skin;
