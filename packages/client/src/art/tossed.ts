/** How what the beast is given leaves the hands, in units and seconds: over its eye and into its mouth. */
export const TOSSED = { x: 6, y: -6, vx: 270, vy: -520, g: 2678, life: 0.43 } as const;

/** Where it is, from where it is given, when `t` of its way has gone by, from 0 to 1: for what is drawn along with it. */
export function tossed(t: number): { x: number; y: number } {
  const { x, y, vx, vy, g, life } = TOSSED,
    at = t * life;
  return { x: x + vx * at, y: y + vy * at + (g * at * at) / 2 };
}
