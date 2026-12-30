import { ARENA_RX } from '@ce/shared';

/**
 * Enemies, warnings and shots are designed for a screen that shows at least this much of the world, in units. It is a
 * little less than 640x360 so that a window with the bars of the browser keeps the scale of the full screen.
 */
export const MIN_VIEW = { width: 560, height: 300 } as const;
/** How much more than that the tighter side may show, so that nobody ends up too small to be seen. */
const MAX_EXTRA = 1.5;

/** Beyond the farm there is nothing to see, but for the head of the beast when somebody comes near its mouth. */
const EDGE = 70,
  HEAD = 150;
/** Up to which point of the world the screen may show on each side, with the player there. */
export const lastSeen = (x: number): { left: number; right: number } => ({
  left: -ARENA_RX - EDGE,
  right: ARENA_RX + EDGE + (HEAD - EDGE) * Math.max(0, Math.min(1, (x - 150) / 80)),
});

/** The menu shows the whole beast, as far to the right as it goes: on the left there are the buttons. */
export const menuScale = (width: number, height: number): number => Math.min(width / 1180, height / 520);
export const menuCenter = (width: number): number => ARENA_RX + HEAD + 5 - width / 2;

/**
 * CSS pixels per unit of the world in a window of that size. A whole number of pixels of the canvas, of which there are
 * `resolution` in each CSS pixel, so that all those of a drawing are the same size. Between 1 and 2 a whole number
 * could show almost twice as much as another window, and then the drawing gives way.
 */
export function gameScale(width: number, height: number, resolution: number): number {
  // Browsers round the size of the window down: with zoom, 1920 pixels can come as 1919.5.
  const fit = Math.min(
    Math.ceil(width * resolution) / MIN_VIEW.width,
    Math.ceil(height * resolution) / MIN_VIEW.height,
  );
  const whole = Math.floor(fit);
  return (fit > whole * MAX_EXTRA ? fit : whole) / resolution;
}

/** A part of the world, in its units. */
export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** From the middle of a plot up to the dial of its plant, which stands under it. */
const OVER = 47;
/** What a dial takes on each side of its middle, with the arrow too. */
const DIAL = 15,
  POINTING = 27;

/**
 * Writes in `out` where the dial of a plant goes, and which of the eight arrows says where its plot is, clockwise from
 * the right: -1 if it is on the screen. Out of it, the dials stay in an ellipse, which leaves the corners to the
 * interface.
 */
export function signPlace(
  { left, top, width, height }: Rect,
  x: number,
  y: number,
  out: { x: number; y: number; arrow: number },
): void {
  const right = left + width,
    bottom = top + height;
  if (x > left && x < right && y - 8 > top && y < bottom) {
    out.x = Math.max(left + DIAL, Math.min(right - DIAL, x));
    out.y = Math.max(top + DIAL, y - OVER);
    out.arrow = -1;
    return;
  }
  const [cx, cy] = [left + width / 2, top + height / 2],
    [dx, dy] = [x - cx, y - cy];
  const part = 1 / Math.hypot(dx / (width / 2 - POINTING), dy / (height / 2 - POINTING));
  out.x = cx + dx * part;
  out.y = cy + dy * part;
  out.arrow = Math.round((Math.atan2(dy, dx) / (Math.PI * 2)) * 8 + 8) % 8;
}

/** Half of what «¡Justo a tiempo!» takes. */
const CHEER = { half: 66, up: 8 } as const;
/** Where the middle of it goes, over whoever stands there. It stays whole on the screen. */
export const cheerPlace = ({ left, top, width }: Rect, x: number, y: number): { x: number; y: number } => ({
  x: Math.round(Math.max(left + CHEER.half, Math.min(left + width - CHEER.half, x))),
  y: Math.round(Math.max(top + CHEER.up, y - OVER)),
});
