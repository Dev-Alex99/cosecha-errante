import { OVER, type Rect } from './framing.ts';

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
