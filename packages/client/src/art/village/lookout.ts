import { INK, RAMPS } from '../palette.ts';
import { lerp, noise, stepOf } from './pen.ts';
import {
  start,
  area,
  box,
  boards,
  stones,
  tiles,
  beam,
  shade,
  window,
  ivy,
  rubble,
  scaffold,
  type Stage,
  type Built,
} from './walls.ts';

const { ash: ASH, root: WOOD, straw: STRAW, silk: BRICK, blossom: PINK, shell: STONE, wetSoil: BLACK } = RAMPS;

/** The lookout: a tower over the head of the old beast, from where one sees where to go next. */
export function lookout(stage: Stage): Built {
  const b = start();
  const { body: pen, ground, glow } = b;
  const tower = (tall: number, broken: boolean): void => {
    pen.paint(
      [-20, -tall - 8, 20, 6],
      (x, y) => {
        const half = lerp(13, 10.4, -y / 74);
        const n = x / half;
        if (Math.abs(n) > 1) return null;
        const sag = Math.sqrt(1 - n * n) * 3.6;
        const top = broken ? tall - Math.floor(noise(x + 60, 4, 6) * 5) * 4 - (x > 1 ? 12 : 0) : tall;
        if (y > sag || y < -top + sag) return null;
        const u = Math.asin(n) * 13;
        return stones(STONE, 0.5 - n * 0.55, 12, 7)(u, y - sag);
      },
      INK,
    );
  };
  shade(ground, -12, 12, 6);
  if (stage === 'ruin') {
    tower(40, true);
    pen.poly(
      [
        [-5, 2],
        [-5, -9],
        [-2, -13],
        [3, -13],
        [5, -9],
        [5, 2],
      ],
      BLACK[0],
      { edge: STONE[1] },
    );
    rubble(pen, 14, 4, 34, 9, STONE.slice(0, 5), 71);
    ivy(pen, [-13, 0], [-11, -34], 10, 73);
    beam(pen, [10, -20], [28, 4], 1.5);
    return b;
  }
  if (stage === 'half') {
    tower(52, false);
    pen.poly(
      [
        [-5, 2],
        [-5, -9],
        [-2, -13],
        [3, -13],
        [5, -9],
        [5, 2],
      ],
      BLACK[0],
      { edge: STONE[1] },
    );
    pen.ball(0, -50, 10.4, 3.4, [BLACK[1]], { edge: STONE[4] });
    ivy(pen, [-13, 0], [-12, -16], 5, 73);
    scaffold(pen, -17, 17, 56, 77);
    return b;
  }
  tower(58, false);
  area(
    pen,
    [
      [-5, 2.5],
      [-5, -9],
      [-2, -13],
      [3, -13],
      [5, -9],
      [5, 2.5],
    ],
    boards(BRICK, 0.35, 2, 3),
    STONE[5],
  );
  window(b, 0, -30, 5, 8);
  // The room, wider than what holds it, with a rail around.
  for (const s of [-1, 1]) beam(pen, [s * 9, -46], [s * 16, -57], 1.4);
  area(
    pen,
    [
      [-19, -57],
      [19, -57],
      [17, -62],
      [-17, -62],
    ],
    boards(WOOD.slice(1), 0.5, 2, 4),
  );
  area(pen, box(-12, -82, 12, -61), boards(WOOD, 0.55, 5, 4));
  for (const x of [-6.5, 6.5]) window(b, x, -72, 6, 9);
  for (let i = 0; i <= 6; i++) pen.poly(box(-19 + i * 6.2, -67, -18 + i * 6.2, -58), WOOD[3], { edge: INK });
  pen.poly(box(-20, -69, 20, -67), WOOD[3], { edge: INK });
  pen.paint(
    [-22, -112, 22, -74],
    (x, y) => {
      const t = (y + 108) / 30;
      const half = 18 * t ** 0.85;
      const n = x / half;
      if (t <= 0 || Math.abs(n) > 1 || y > -80 + Math.sqrt(1 - n * n) * 4) return null;
      return tiles(PINK.slice(0, 4), 0.42 - n * 0.5, 8)(Math.asin(n) * 13, y);
    },
    INK,
  );
  // What it is for.
  pen.tube(
    [
      [13, -72],
      [28, -80],
    ],
    [1.7, 2.8],
    [STRAW[1], STRAW[2], STRAW[3], STRAW[4]],
    { edge: INK },
  );
  beam(pen, [0, -107], [0, -124], 0.7, ASH);
  area(
    pen,
    [
      [1, -124],
      [18, -121],
      [13, -117],
      [18, -112],
      [1, -113],
    ],
    (x, y) => stepOf([RAMPS.heart[1], RAMPS.heart[2], RAMPS.heart[3]], 0.4 + Math.sin(x * 0.5 + y * 0.2) * 0.35),
  );
  glow.ball(0, -100, 1.6, 1.6, [STRAW[4]]);
  b.lights.push({ x: 0, y: -60, radius: 56, color: STRAW[3] });
  return b;
}
