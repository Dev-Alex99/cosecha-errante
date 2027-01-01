export const clamp = (v: number, from = 0, to = 1): number => Math.max(from, Math.min(to, v));
export const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
/** From 0 to 1 between those two moments, slow at both ends. */
export function ease(time: number, from: number, to: number): number {
  const k = clamp((time - from) / (to - from));
  return k * k * (3 - 2 * k);
}
/** Always the same number for the same two, from 0 to 1. */
export function chance(n: number, salt = 0): number {
  const s = Math.sin(n * 127.1 + salt * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
/** What is left of a blow of that strength, some seconds later. */
export const after = (time: number, blow: number, strength: number, fades = 5): number =>
  time < blow ? 0 : strength * Math.exp((blow - time) * fades);
