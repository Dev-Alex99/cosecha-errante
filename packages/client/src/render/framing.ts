import { ARENA_RX, ARENA_RY, HILL, WAY } from '@ce/shared';

/**
 * Enemies, warnings and shots are designed for a screen that shows at least this much of the world, in units. It is a
 * little less than 640x360 so that a window with the bars of the browser keeps the scale of the full screen.
 */
export const MIN_VIEW = { width: 560, height: 300 } as const;
/** How much more than that the tighter side may show, so that nobody ends up too small to be seen. */
const MAX_EXTRA = 1.5;

/**
 * The same with a phone in the hands, whose pixels are tiny: at 1 a tick is 2 mm. All those of a drawing are not the same
 * size, which there only somebody who enlarges a picture of it sees.
 */
const ON_A_PHONE = 1.3;

/** Beyond the farm there is nothing to see, but for the head of the beast when somebody comes near its mouth. */
const EDGE = 70,
  HEAD = 150;
/** Beyond the village, there is still the head of whoever carries it. */
const VILLAGE = HILL.x + HILL.rx + 110;
const between = (x: number, from: number, to: number): number => Math.max(0, Math.min(1, (x - from) / (to - from)));
/**
 * Up to which point of the world the screen may show on each side, with the player there. `atVillage`: the beast lies
 * beside it, and they can go.
 */
export const lastSeen = (x: number, atVillage = false): { left: number; right: number } => {
  const right = ARENA_RX + EDGE + (HEAD - EDGE) * between(x, 150, 230);
  return {
    left: -ARENA_RX - EDGE,
    right: atVillage ? right + (VILLAGE - right) * between(x, 230, WAY.to.x) : right,
  };
};

/** Among the ruins, how much nearer to the middle of the village than the player the screen looks. */
const LEANS = { x: 0.55, y: 0.3 } as const;
/** Where the middle of the screen goes with somebody there: at the village, so that most of it is seen from any door. */
export function gaze(x: number, y: number, out: { x: number; y: number }): void {
  const among = between(x, WAY.to.x - 60, WAY.to.x + 40);
  out.x = x + (HILL.x - x) * LEANS.x * among;
  out.y = y + (HILL.y - y) * LEANS.y * among;
}
/** The same, looking a little towards where they aim, on a screen of that size that does not leave the beast. */
export function follow(
  { x, y, aim }: { x: number; y: number; aim: number },
  atVillage: boolean,
  width: number,
  height: number,
  out: { x: number; y: number },
): void {
  out.x = x;
  out.y = y;
  if (atVillage) gaze(x, y, out);
  const { left, right } = lastSeen(x, atVillage),
    most = Math.max(0, ARENA_RY + 48 - height / 2);
  out.x = Math.max(Math.min(0, left + width / 2), Math.min(Math.max(0, right - width / 2), out.x + Math.cos(aim) * 16));
  out.y = Math.max(-most, Math.min(most, out.y + Math.sin(aim) * 10));
}

/** The menu shows the whole beast, as far to the right as it goes: on the left there are the buttons. */
export const menuScale = (width: number, height: number): number => Math.min(width / 1180, height / 520);
export const menuCenter = (width: number): number => ARENA_RX + HEAD - 4 - width / 2;
/** And a little under the middle, so that its shell leaves room for the name of the game. */
export const MENU_MIDDLE = -20;

/**
 * Pixels of the canvas per unit of the world in a window of that size. `resolution`: how many there are in each CSS pixel. A
 * whole number of them, so that all those of a drawing are the same size. Between 1 and 2 a whole number could show almost
 * twice as much as another window, and then the drawing gives way.
 */
function pixelsPerUnit(width: number, height: number, resolution: number): { fit: number; scale: number } {
  // Browsers round the size of the window down: with zoom, 1920 pixels can come as 1919.5.
  const fit = Math.min(
      Math.ceil(width * resolution) / MIN_VIEW.width,
      Math.ceil(height * resolution) / MIN_VIEW.height,
    ),
    whole = Math.floor(fit);
  return { fit, scale: fit > whole * MAX_EXTRA ? fit : whole };
}
/** CSS pixels per unit of the world. */
export function gameScale(width: number, height: number, resolution: number, byTouch = false): number {
  const { fit, scale } = pixelsPerUnit(width, height, resolution);
  return (byTouch ? Math.max(scale, Math.min(fit, ON_A_PHONE * resolution)) : scale) / resolution;
}

/** Where a scene says that the screen looks, in the units of the world, and whether the beast keeps still under it. */
export interface Look {
  x: number;
  y: number;
  scale: number;
  still: boolean;
  /** From 0, by day, to 1, at night. */
  dark: number;
  /** What grows there while nobody plays is seen. */
  home?: boolean;
}

/** A canvas of that size has room for the interface as it was designed, where each of its pixels takes two. */
const DESIGNED = { width: 1280, height: 561 } as const;
/**
 * How many times larger than there the interface is: as the world, so that their pixels are of the same size, if it all
 * fits. In what is smaller, and with fingers, which are always as large, the styles say.
 */
export function interfaceScale(width: number, height: number, resolution: number, byTouch = false): number {
  if (byTouch) return 1;
  // It fits exactly in the usual screens, and 2560 pixels can come as 1706 of 1.5: as many as there can be in the window.
  const pixels = (size: number): number => Math.ceil((size + 1) * resolution) - 1,
    most = 2 * Math.min(pixels(width) / DESIGNED.width, pixels(height) / DESIGNED.height);
  return Math.max(1, Math.floor(Math.min(pixelsPerUnit(width, height, resolution).scale, most)) / resolution / 2);
}

/** A part of the world, in its units. */
export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** From the middle of a plot up to the dial of its plant, which stands under it. */
export const OVER = 47;
/** Half of what «¡Justo a tiempo!» takes. */
const CHEER = { half: 66, up: 8 } as const;
/** Where the middle of it goes, over whoever stands there. It stays whole on the screen. */
export const cheerPlace = ({ left, top, width }: Rect, x: number, y: number): { x: number; y: number } => ({
  x: Math.round(Math.max(left + CHEER.half, Math.min(left + width - CHEER.half, x))),
  y: Math.round(Math.max(top + CHEER.up, y - OVER)),
});
