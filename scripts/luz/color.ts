// How far apart two colours look, also to someone who confuses some of them.

export type Rgb = readonly [red: number, green: number, blue: number];
/** Lightness, from 0 to 100, and the two axes of colour of CIELAB. */
export type Lab = readonly [number, number, number];
type Matrix = readonly [Rgb, Rgb, Rgb];

/** Machado, Oliveira and Fernandes (2009), complete deficiency, on linear light. */
const SIGHTS = {
  normal: [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
} as const satisfies Record<string, Matrix>;

export type Sight = keyof typeof SIGHTS;
export const SIGHT_NAMES = Object.keys(SIGHTS) as Sight[];

const XYZ: Matrix = [
  [0.4124 / 0.9505, 0.3576 / 0.9505, 0.1805 / 0.9505],
  [0.2126, 0.7152, 0.0722],
  [0.0193 / 1.089, 0.1192 / 1.089, 0.9505 / 1.089],
];

const linear = Float64Array.from({ length: 256 }, (_, n) =>
  n / 255 <= 0.04045 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4,
);
const times = ([a, b, c]: Matrix, [x, y, z]: Rgb): [number, number, number] => [
  a[0] * x + a[1] * y + a[2] * z,
  b[0] * x + b[1] * y + b[2] * z,
  c[0] * x + c[1] * y + c[2] * z,
];
const curve = (n: number): number => (n > 0.008856 ? Math.cbrt(n) : 7.787 * n + 16 / 116);

/** What that person sees of a colour whose channels are whole numbers from 0 to 255. */
export function labOf([r, g, b]: Rgb, sight: Sight = 'normal'): Lab {
  const seen = times(SIGHTS[sight], [linear[r], linear[g], linear[b]]).map((n) => Math.min(1, Math.max(0, n)));
  const [x, y, z] = times(XYZ, seen as [number, number, number]).map(curve);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/** ΔE of 1976. Under 20, at the size of the game and in motion, it is hard to tell one from the other. */
export const distance = (a: Lab, b: Lab): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
