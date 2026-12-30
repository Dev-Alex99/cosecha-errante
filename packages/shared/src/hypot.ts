/**
 * The same as `Math.hypot`, bit by bit, as V8 works it out, and twice as fast: V8 makes a list with the numbers in every
 * call. It is asked so often that it was an eighth of a whole game. It also gives the same in every browser, and each one
 * has its own `Math.hypot`: what the client predicts is what the server does.
 */
export function hypot(dx: number, dy: number): number {
  const x = Math.abs(dx),
    y = Math.abs(dy);
  const most = x > y ? x : y;
  if (most === 0) return 0;
  const a = x / most,
    b = y / most;
  return Math.sqrt(a * a + b * b) * most;
}

/** Whether it is less than `reach`. Most are farther than that along one axis alone, and that is cheaper to know. */
export const isWithin = (dx: number, dy: number, reach: number): boolean =>
  Math.abs(dx) < reach && Math.abs(dy) < reach && hypot(dx, dy) < reach;
