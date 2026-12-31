import { INK, RAMPS, type Ramp } from '../palette.ts';
import { clamp, dice, noise, stepOf, type P } from './pen.ts';
import {
  start,
  area,
  box,
  plaster,
  stones,
  beam,
  shade,
  ivy,
  rubble,
  scaffold,
  type Stage,
  type Built,
} from './walls.ts';

const {
  ash: ASH,
  straw: STRAW,
  linen: LINEN,
  pumpkin: CLAY,
  stream: SLATE,
  wing: GLASS,
  spring: MOSS,
  leaf: LEAF,
  shell: STONE,
} = RAMPS;

/** The seed house: glass on ribs, warm and green inside. */
export function seedhouse(stage: Stage): Built {
  const b = start();
  const { body: pen, ground } = b;
  const W = 36,
    HIGH = 15,
    DOME = 27;
  shade(ground, -W, W, 18);
  const top = (x: number): number => -HIGH - DOME * Math.sqrt(Math.max(0, 1 - (x / W) ** 2)) ** 0.85;
  const whole = stage === 'done' ? 1 : stage === 'half' ? 0.62 : 0.2;
  // What is behind the glass: earth and leaves.
  pen.paint(
    [-W, -HIGH - DOME - 16, W, 0],
    (x, y) => {
      if (Math.abs(x) >= W || y < top(x) || y > -4) return null;
      if (stage === 'ruin') return noise(x + 60, y + 60, 7) > 0.45 ? MOSS[1] : MOSS[0];
      return SLATE[0];
    },
    INK,
  );
  if (stage !== 'ruin')
    for (let i = 0; i < 22; i++) {
      const x = -W + 5 + (i / 21) * (W * 2 - 10);
      const tall = 7 + dice(i, 3) * 17;
      pen
        .tube(
          [
            [x, -5],
            [x + (dice(i, 4) - 0.5) * 6, -5 - tall],
          ],
          [0.7, 0.5],
          [LEAF[1]],
        )
        .ball(x + (dice(i, 4) - 0.5) * 6, -5 - tall, 3.6, 3, LEAF.slice(0, 4));
      if (i % 3 === 0) pen.ball(x + 1, -8 - tall * 0.6, 1.8, 1.8, (i % 2 ? RAMPS.chili : CLAY).slice(2));
    }
  const pane = 9;
  pen.paint([-W, -HIGH - DOME, W, -4], (x, y) => {
    if (Math.abs(x) >= W - 0.5 || y < top(x) + 0.5) return null;
    const n = Math.asin(clamp(x / W, -1, 1)) / (Math.PI / 2);
    const [i, j] = [Math.floor((n + 1) * 4), Math.floor((y + 100) / pane)];
    if (dice(i, j, 77) > whole) return null;
    const shine = (x * 0.8 + y + 200) % 23;
    if (shine < 3) return GLASS[2];
    if (shine < 8 || (x < -W * 0.45 && y < -20))
      return dice(Math.floor(x), Math.floor(y), 1) < 0 ? null : (Math.floor(x) + Math.floor(y)) % 2 ? GLASS[1] : null;
    return null;
  });
  const FRAME: Ramp = stage === 'ruin' ? [ASH[0], ASH[1], ASH[2]] : [LINEN[2], LINEN[3], LINEN[4]];
  for (let i = 0; i <= 8; i++) {
    if (stage === 'ruin' && (i === 3 || i === 5 || i === 6)) continue;
    const n = Math.sin(((i / 4 - 1) * Math.PI) / 2);
    const x = n * W;
    pen.tube(
      Array.from({ length: 2 }, (_, j) => [x, j ? -4 : top(x * 0.999)] as P),
      [0.9],
      FRAME,
      { edge: i % 4 === 0 ? INK : undefined },
    );
  }
  pen.tube(
    [
      [-W, -HIGH],
      [-W * 0.96, -HIGH - DOME * 1.18],
      [W * 0.96, -HIGH - DOME * 1.18],
      [W, -HIGH],
    ],
    [1.3],
    FRAME,
    { edge: INK },
  );
  if (stage !== 'ruin')
    for (const y of [-HIGH, -HIGH - 13])
      pen.poly(
        box(
          -Math.sqrt(1 - ((-y - HIGH) / DOME) ** 2) * W * 0.98,
          y - 0.6,
          Math.sqrt(1 - ((-y - HIGH) / DOME) ** 2) * W * 0.98,
          y + 0.8,
        ),
        LINEN[3],
      );
  area(pen, box(-W - 1, -7, W + 1, 1), stones(STONE, stage === 'ruin' ? 0.2 : 0.5, 4, 6));
  if (stage === 'ruin') {
    ivy(pen, [-W, -8], [-10, -38], 13, 21);
    ivy(pen, [16, -6], [W, -14], 8, 25);
    rubble(pen, 10, 3, 40, 6, GLASS, 5);
    beam(pen, [4, 4], [26, -12], 1);
    return b;
  }
  // The door, and what is ready to go out.
  pen.poly(box(-7, -24, 7, 1), LINEN[3], { edge: INK });
  area(
    pen,
    box(-5, -22, 5, 1),
    (x, y) => (y > -9 ? stepOf(MOSS, 0.4) : (x + y + 90) % 9 < 3 ? GLASS[2] : GLASS[1]),
    undefined,
  );
  pen.poly(box(-7, -10, 7, -8.6), LINEN[3]);
  // A sprout over the door says whose house it is.
  pen.ball(0, -29, 6, 5.4, LINEN.slice(1), { edge: INK });
  pen
    .tube(
      [
        [0, -26],
        [0, -30],
      ],
      [0.6],
      [LEAF[1]],
    )
    .ball(-2, -31, 2.2, 1.4, [LEAF[3]], { turn: 0.1 })
    .ball(2, -31, 2.2, 1.4, [LEAF[2]], { turn: -0.1 });
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const x = s * (13 + i * 8);
      area(pen, box(x - 3, 1, x + 3, 6), plaster(CLAY, 0.35, 6));
      pen
        .tube(
          [
            [x, 1],
            [x, -3 - i],
          ],
          [0.6],
          [LEAF[1]],
        )
        .ball(x - 1.6, -4 - i, 2.2, 1.6, [LEAF[3]])
        .ball(x + 1.6, -4 - i, 2.2, 1.6, [LEAF[2]]);
    }
  if (stage === 'done')
    for (const x of [-22, 0, 22]) {
      b.glow.ball(x, -20, 2.6, 2.2, [STRAW[4]]);
      pen.ball(x, -20, 2.6, 2.2, [STRAW[4]]);
      b.lights.push({ x, y: -2, radius: 40, color: LEAF[4] });
    }
  else scaffold(pen, 12, W + 3, 34, 9);
  return b;
}
