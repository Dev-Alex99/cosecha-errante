import { dice } from './painting.ts';

/** The nearest stone to a point. */
export interface Stone {
  /** How far its border is. */
  edge: number;
  /** What tells it from the others, from 0 to 1. */
  id: number;
  /** From its middle to the point. */
  dx: number;
  dy: number;
}

/** A floor of stones of that size. With `wrap`, it repeats every so many units. */
export function stones(x: number, y: number, size: number, wrap = 0): Stone {
  const count = wrap / size,
    of = (n: number): number => (wrap ? ((n % count) + count) % count : n);
  const [i, j] = [Math.floor(x / size), Math.floor(y / size)];
  let first = Infinity,
    second = Infinity,
    [id, dx, dy] = [0, 0, 0];
  for (let v = j - 1; v <= j + 1; v++)
    for (let u = i - 1; u <= i + 1; u++) {
      const [a, b] = [of(u), of(v)];
      const px = (u + 0.15 + dice(a, b, size) * 0.7) * size - x,
        py = (v + 0.15 + dice(a, b, size + 1) * 0.7) * size - y;
      const far = Math.sqrt(px * px + (py * 1.25) ** 2);
      if (far >= first) {
        second = Math.min(second, far);
        continue;
      }
      [second, first] = [first, far];
      [id, dx, dy] = [dice(a, b, size + 2), -px, -py];
    }
  return { edge: second - first, id, dx, dy };
}
