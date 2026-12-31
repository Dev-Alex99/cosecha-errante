import { INK, RAMPS, type Ramp } from '../palette.ts';
import { noise, type P } from './pen.ts';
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
  shellOf,
  scaffold,
  type Stage,
  type Built,
  type Skin,
} from './walls.ts';

const { ash: ASH, root: WOOD, straw: STRAW, stream: SLATE, basalt: DARK, lava: FIRE, wetSoil: BLACK } = RAMPS;

/**
 * The workshop: stone, a blue roof, a chimney that never rests and a forge under a shed. `rich`: its second level, with a
 * lit loft and what it makes hanging from its front.
 */
export function workshop(stage: Stage, rich = false): Built {
  const b = start();
  const { body: pen, ground, glow } = b;
  const [L, R] = [-20, 34],
    HIGH = 26;
  const wall = (light: number): Skin => stones(ASH, light, 2, 7);
  shade(ground, stage === 'ruin' ? L : -44, R, 20);
  if (stage === 'ruin') {
    shellOf(b, L, R, 30, 20, wall, (t) => 0.95 - Math.abs(t - 0.86) * 1.5, 31);
    // The chimney is what stands longest.
    area(pen, box(20, -58, 31, -20), stones(ASH, 0.42, 3, 6));
    pen.poly(box(18.5, -60, 32.5, -56), ASH[3], { edge: INK });
    pen.poly(
      [
        [-2, 0],
        [-2, -14],
        [2, -19],
        [8, -19],
        [12, -14],
        [12, 0],
      ],
      BLACK[0],
      { edge: ASH[3] },
    );
    // An anvil, that nobody could take away.
    pen
      .poly(
        [
          [-38, 0],
          [-35, -5],
          [-39, -9],
          [-44, -11],
          [-26, -11],
          [-28, -7],
          [-31, -5],
          [-28, 0],
        ],
        DARK[2],
        { edge: INK },
      )
      .poly(box(-43, -11, -26, -10), ASH[2]);
    rubble(pen, -12, 5, 44, 11, ASH, 41);
    ivy(pen, [R - 4, 0], [R - 2, -30], 9, 33);
    ivy(pen, [L, -2], [L + 8, -8], 5, 37);
    beam(pen, [-16, 3], [10, -15], 1.6);
    return b;
  }
  const done = stage === 'done';
  // The chimney goes behind the roof.
  area(pen, box(19, -74, 30, -30), stones(ASH, 0.45, 3, 6));
  pen.poly(box(17.5, -76, 31.5, -72), ASH[3], { edge: INK });
  if (done)
    for (let i = 5; i >= 0; i--)
      pen.ball(24 + i * 3.6 + Math.sin(i) * 2, -79 - i * 6.4, 3 + i * 1.1, 2.6 + i, [ASH[2], ASH[3], ASH[4]]);
  area(pen, box(L, -HIGH, R, 0), wall(0.5));
  for (const x of [L + 1.6, R - 1.6]) beam(pen, [x, 0], [x, -HIGH], 1.6);
  const roof: P[] = [
    [L - 5, -HIGH + 3],
    [L + 5, -HIGH - 26],
    [R - 5, -HIGH - 26],
    [R + 5, -HIGH + 3],
  ];
  if (done) {
    area(pen, roof, tiles([RAMPS.stream[0], '#3470ae', RAMPS.stream[1], RAMPS.stream[2]] as Ramp, 0.42, 4));
    beam(pen, [L + 4, -HIGH - 26], [R - 4, -HIGH - 26], 1.5, [SLATE[1], SLATE[2], SLATE[3]]);
  } else {
    area(pen, roof, (x, y) =>
      (x + (y + HIGH) * -0.3 + 200) % 9 < 2
        ? WOOD[3]
        : (y + 200) % 9 < 1.6
          ? WOOD[2]
          : x < 2
            ? tiles(SLATE, 0.3, 4)(x, y)
            : BLACK[1],
    );
    beam(pen, [L + 4, -HIGH - 26], [R - 4, -HIGH - 26], 1.5);
  }
  pen.poly(box(L - 1, -HIGH + 3, R + 1, -HIGH + 5), ASH[0]);
  // The door is round, and the window has light when somebody works.
  pen.poly(
    [
      [2, 0],
      [2, -13],
      [5, -18],
      [11, -18],
      [14, -13],
      [14, 0],
    ],
    WOOD[3],
    { edge: INK },
  );
  area(
    pen,
    [
      [4, 0],
      [4, -12],
      [6, -16],
      [10, -16],
      [12, -12],
      [12, 0],
    ],
    boards(WOOD, 0.3, 8, 3),
    undefined,
  );
  window(b, 24, -12, 8, 7, done, WOOD[3]);
  window(b, -10, -12, 8, 7, done, WOOD[3]);
  // The forge, under a shed of its own.
  for (const x of [-42, -24]) beam(pen, [x, 2], [x, -20], 1.4);
  area(pen, box(-40, -15, -25, 0), stones(ASH, 0.12, 6, 6));
  area(
    pen,
    [
      [-37, 0],
      [-37, -7],
      [-34, -11],
      [-30, -11],
      [-28, -7],
      [-28, 0],
    ],
    () => (done ? FIRE[1] : BLACK[0]),
  );
  if (done) {
    area(
      glow,
      [
        [-36, 0],
        [-36, -6],
        [-33, -10],
        [-31, -10],
        [-29, -6],
        [-29, 0],
      ],
      (x, y) => (y > -4 - noise(x + 50, 3, 2) * 5 ? FIRE[4] : FIRE[2]),
      undefined,
    );
    b.lights.push({ x: -33, y: 6, radius: 62, color: FIRE[2] });
  }
  area(
    pen,
    [
      [-48, -17],
      [-44, -31],
      [-21, -31],
      [-21, -17],
    ],
    done ? tiles(SLATE, 0.34, 5) : boards(WOOD, 0.3, 9),
  );
  pen
    .poly(
      [
        [-51, 5],
        [-49, 1],
        [-54, -2],
        [-58, -4],
        [-41, -4],
        [-43, 0],
        [-45, 1],
        [-43, 5],
      ],
      DARK[2],
      { edge: INK },
    )
    .poly(box(-57, -4, -41, -3), ASH[3]);
  // Its sign: a cog as big as its door.
  const [gx, gy] = [8, -HIGH - 11];
  for (let i = 0; i < 8; i++)
    pen.tube(
      [
        [gx, gy],
        [gx + Math.cos((i / 8) * 6.283) * 8.6, gy + Math.sin((i / 8) * 6.283) * 8.6],
      ],
      [1.7],
      STRAW.slice(1, 4),
      { edge: INK },
    );
  pen
    .ball(gx, gy, 6.6, 6.6, STRAW.slice(1), { edge: undefined })
    .ball(gx, gy, 2.6, 2.6, [SLATE[0]], { edge: STRAW[1] });
  if (!done) scaffold(pen, -4, R + 4, 40, 17);
  else for (const [i, x] of [18, 23, 28].entries()) beam(pen, [x, 4], [x + 6 - i, -12], 1, WOOD.slice(1));
  if (rich) furnish(b, L, R, HIGH);
  return b;
}

/** What the second level adds: a loft with a light, chillies that dry under the eaves, spices and a carved pumpkin. */
function furnish(b: Built, L: number, R: number, HIGH: number): void {
  const { body: pen, glow } = b;
  const [x, y] = [24, -HIGH - 6];
  // The loft, with a roof of its own over the big one.
  area(pen, box(x - 6, y - 12, x + 6, y), boards(WOOD, 0.5, 4, 3));
  pen
    .poly(
      [
        [x - 9, y - 11],
        [x, y - 20],
        [x + 9, y - 11],
      ],
      SLATE[1],
      { edge: INK },
    )
    .poly(
      [
        [x - 9, y - 11],
        [x, y - 20],
        [x, y - 17],
        [x - 6, y - 11],
      ],
      SLATE[2],
    );
  window(b, x, y - 1, 6, 7, true, WOOD[3]);
  // From the eaves: chillies, and a cob in between.
  for (let i = 0; i < 7; i++) {
    const at = L + 5 + i * 3.4;
    pen.tube(
      [
        [at, -HIGH + 5],
        [at + (i % 2 ? 1 : -1), -HIGH + 9 + (i % 3)],
      ],
      [1.3, 0.6],
      i % 3 === 1 ? RAMPS.corn.slice(1) : RAMPS.chili.slice(1),
    );
  }
  // At the door, bowls of spice on a plank and a pumpkin with its light inside.
  pen.poly(box(-19, 1, -5, 3), WOOD[3], { edge: INK });
  for (const [i, ramp] of [RAMPS.chili, RAMPS.straw, RAMPS.leaf].entries())
    pen.ball(-16.5 + i * 4.6, -0.5, 2.1, 2, ramp.slice(2), { edge: INK });
  const [px, py] = [R + 6, 1];
  pen.ball(px, py - 4, 5.4, 4.6, RAMPS.pumpkin.slice(1), { edge: INK });
  glow
    .poly(box(px - 3, py - 6, px - 1, py - 4), FIRE[4])
    .poly(box(px + 1, py - 6, px + 3, py - 4), FIRE[4])
    .poly(box(px - 3, py - 2.5, px + 3, py - 1.5), FIRE[3]);
}
