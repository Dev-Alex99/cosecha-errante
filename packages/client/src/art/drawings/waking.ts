import { cheer } from '../cheer.ts';
import type { ClipDrawing, EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS, type Color, type Ramp } from '../palette.ts';
import { around, burst, film, shadow, star, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// What is seen around a plant that is about to wake up, whichever it is, and what is seen when somebody gets there. The
// layer `team` takes the colour of its crop.

const SIZE = { width: 240, height: 150 };
const [X, Y] = [120, 75];
const { soil: SOIL, wetSoil: DEEP, root: ROOT, leaf: LEAF, corn: GOLD, straw: STRAW, team: LIGHT } = RAMPS;
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);
/** The floor is seen from above, a bit from the front. */
const FLAT = 0.6;

const onFloor = (turn: number, far: number): [number, number] => [
  X + Math.cos(turn * Math.PI * 2) * far,
  Y + Math.sin(turn * Math.PI * 2) * far * FLAT,
];

/** Each crack: where it goes, in turns, how far and to which side it bends. */
const CRACKS = [
  [0.02, 29, 1],
  [0.13, 24, -1],
  [0.25, 20, 1],
  [0.36, 25, 1],
  [0.49, 30, -1],
  [0.6, 23, 1],
  [0.72, 19, -1],
  [0.87, 25, 1],
] as const;

/** `open`: from 0 to 1, how far they have got and how much light comes out of them. */
function cracks(open: number): { ground: Sketch; team: Sketch } {
  const ground = blank(),
    team = blank();
  CRACKS.forEach(([turn, long, bend], i) => {
    const far = 9 + (long - 9) * Math.min(1, open * (1.15 - (i % 3) * 0.12));
    const points = [0, 1, 2, 3, 4].map((k) => {
      const away = 8 + ((far - 8) * k) / 4;
      return onFloor(turn + (k % 2 ? 0.022 : -0.012) * bend, away);
    });
    for (let k = 0; k < 4; k++) {
      const thick = Math.max(0.6, (1.9 - k * 0.35) * (0.5 + open * 0.6));
      ground.tube([points[k], points[k + 1]], [thick], [DEEP[0]]);
      if (open > 0.3) team.tube([points[k], points[k + 1]], [thick * 0.5], [k < 2 ? LIGHT[3] : LIGHT[2]]);
    }
    // Another one leaves it.
    if (open < 0.55) return;
    const [x, y] = points[2],
      [ex, ey] = onFloor(turn + 0.07 * bend, 8 + (far - 8) * 0.85);
    ground.tube(
      [
        [x, y],
        [ex, ey],
      ],
      [0.8],
      [DEEP[0]],
    );
  });
  return { ground, team };
}

/** A wave that goes along the ground: it gets thinner, and then it breaks. */
function wave(t: number): Sketch {
  const far = 16 + 100 * (1 - (1 - t) ** 1.6),
    thick = 3.6 * (1 - t) + 1.1;
  return blank()
    .ball(X, Y, far, far * FLAT, [LIGHT[3]])
    .repaint((color, x, y) => {
      const [dx, dy] = [x + 0.5 - X, (y + 0.5 - Y) / FLAT];
      const from = far - Math.hypot(dx, dy);
      if (from > thick) return null;
      const turn = Math.atan2(dy, dx) / (Math.PI * 2) + 0.5;
      const gap = Math.abs(((turn * 16) % 1) - 0.5) * 2;
      if (gap < t * 1.25 - 0.35) return null;
      return from > thick * 0.55 ? LIGHT[2] : color;
    });
}

/** Some earth that it leaves at each place where it goes in or comes out. */
const crumbs = (on: Sketch, x: number): Sketch =>
  on.ball(x, Y, 3, 1.7, SOIL.slice(0, 4)).ball(x - 2, Y + 0.6, 1.3, 1.1, SOIL.slice(1, 4));

/** A part of the root that goes to the heart: it comes out of the ground and goes in again. */
function arch(high: number, lean: number): { ground: Sketch; body: Sketch; team: Sketch } {
  const ground = shadow(blank(), X, Y, 8),
    body = blank(),
    team = blank();
  const over: [number, number][] = [
    [X - 6, Y],
    [X - 5 + lean, Y - high * 1.5],
    [X + 5 + lean, Y - high * 1.5],
    [X + 6, Y],
  ];
  body.tube(over, [2.6, 2.3], ROOT);
  // A thorn, and what runs inside it.
  body.tube(
    [
      [X + lean * 0.7 - 1, Y - high],
      [X + lean - 3, Y - high - 5],
    ],
    [1.4, 0.4],
    ROOT.slice(1),
  );
  crumbs(crumbs(body, X - 6), X + 6);
  team.rect(X + lean * 0.7 + 1, Y - high - 1, 2, 1, LIGHT[3]).rect(X + lean * 0.7 + 4, Y - high + 1, 1, 2, LIGHT[2]);
  return { ground, body: body.contour(INK), team };
}
/** And its end, which looks for the heart: it shines more than the rest. */
function tip(high: number, lean: number): { ground: Sketch; body: Sketch; team: Sketch } {
  const ground = shadow(blank(), X, Y, 6),
    body = blank(),
    team = blank();
  body.tube(
    [
      [X - 2, Y],
      [X - 4 - lean, Y - high * 0.7],
      [X + lean, Y - high],
    ],
    [3, 2, 0.9],
    ROOT,
  );
  for (const side of [-1, 1])
    body.tube(
      [
        [X - 2.5, Y - high * 0.4],
        [X - 2.5 + side * 6, Y - high * 0.62],
      ],
      [1.3, 0.4],
      ROOT.slice(1),
    );
  crumbs(crumbs(body, X - 5), X + 2);
  body.contour(INK).ball(X + lean, Y - high - 1, 3.2, 3.2, [INK]);
  team.ball(X + lean, Y - high - 1, 2.3, 2.3, LIGHT.slice(1));
  return { ground, body, team };
}
const heap = (): { ground: Sketch; body: Sketch } => ({
  ground: shadow(blank(), X, Y, 6),
  body: crumbs(crumbs(blank().ball(X, Y - 0.5, 5, 2.4, SOIL.slice(0, 4)), X - 4), X + 4).contour(INK),
});

/** Its petals are the seconds that are left. Where one has fallen there is a stub, so that it is known how many there were. */
function dial(count: number, left: number): { body: Sketch; team: Sketch } {
  const body = blank(),
    team = blank(),
    big = count > 6 ? 2 : 2.6;
  for (let i = 0; i < count; i++) {
    // They fall one after another, clockwise from the top.
    const turn = -0.25 + (i + 0.5) / count,
      there = i >= count - left;
    const [cos, sin] = [Math.cos(turn * Math.PI * 2), Math.sin(turn * Math.PI * 2)];
    if (there) {
      const petal = (on: Sketch, ramp: Ramp, more: number): Sketch =>
        on.ball(X + cos * 9.4, Y + sin * 9.4, 3.3 + more, big + more, ramp, { turn });
      petal(body, [INK], 1);
      petal(team, LIGHT, 0);
    } else body.ball(X + cos * 7.8, Y + sin * 7.8, 1.6, 1.6, [INK]);
  }
  body.ball(X, Y, 8.2, 8.2, [INK]).ball(X, Y, 7.4, 7.4, [STRAW[1]]).ball(X, Y, 6.6, 6.6, [DEEP[1]]);
  // The petals are over the rim of the middle, but not over what is inside.
  team.repaint((color, x, y) => (Math.hypot(x + 0.5 - X, y + 0.5 - Y) < 7.4 ? null : color));
  return { body, team };
}

/** To where the plant is, out of the dial. */
function arrow(turn: number): { body: Sketch; team: Sketch } {
  const [cos, sin] = [Math.cos(turn * Math.PI * 2), Math.sin(turn * Math.PI * 2)];
  const at = (ahead: number, aside: number): [number, number] => [
    X + cos * ahead - sin * aside,
    Y + sin * ahead + cos * aside,
  ];
  return {
    body: blank().poly([at(24, 0), at(13.5, 8.5), at(13.5, -8.5)], INK),
    team: blank().poly([at(22, 0), at(15, 6), at(15, -6)], LIGHT[3]),
  };
}

type Tinted = Omit<Pose, 'glow'> & { team?: Sketch };
/** As `film`, for what also takes a colour. */
const tinted = (poses: readonly Tinted[], ticks: number | readonly number[]): ClipDrawing => {
  const list = (layer: 'ground' | 'body' | 'team') =>
    poses.some((pose) => pose[layer]) && { [layer]: poses.map((pose) => pose[layer] ?? blank()) };
  return { ticks, outline: false, ...list('ground'), ...list('body'), ...list('team') };
};

const ring = (far: number, thick: number, colors: readonly Color[]): Pose => ({
  ground: blank()
    .ball(X, Y, far, far * FLAT, [colors[0]])
    .repaint((color, x, y) => {
      const from = far - Math.hypot(x + 0.5 - X, (y + 0.5 - Y) / FLAT);
      return from > thick ? null : from > thick * 0.5 ? (colors[1] ?? color) : color;
    }),
});
/** Leaves or petals around the place where it was, each one pointing outwards. */
function crown(on: Sketch, count: number, far: number, long: number, ramp: Ramp, spin = 0, up = 0): Sketch {
  for (const turn of around(count, spin).toSorted((a, b) => Math.sin(a * Math.PI * 2) - Math.sin(b * Math.PI * 2))) {
    const [x, y] = onFloor(turn, far),
      [tx, ty] = onFloor(turn + 0.02, far + long);
    const [mx, my] = onFloor(turn - 0.012, far + long * 0.55);
    on.tube(
      [
        [x, y - up],
        [mx, my - up - 2],
        [tx, ty - up],
      ],
      [0.5, Math.max(0.8, long * 0.2), 0.4],
      ramp,
      { edge: INK },
    );
  }
  return on;
}
const sparkle = (on: Sketch, t: number, reach: number, ramp: Ramp, count = 9): Sketch =>
  burst(on, X, Y - 8, t, { angles: around(count, 0.06), reach, rise: 20, size: 1.8, ramp });

/** The light goes back in, the cracks close over it, and leaves stay in their place. */
const saved: Pose[] = [
  { glow: star(blank(), X, Y - 8, 12, SIGNS.flash, 3) },
  { body: crown(blank(), 8, 20, 6, LEAF) },
  {
    body: crown(blank(), 8, 13, 9, LEAF, 0.02),
    glow: sparkle(blank(), 0.2, 20, LEAF.slice(2)),
  },
  {
    body: crown(blank(), 8, 6, 12, LEAF, 0.04),
    glow: sparkle(blank(), 0.4, 20, LEAF.slice(2)),
  },
  { body: crown(blank(), 8, 5, 10, LEAF, 0.05, 1), glow: sparkle(blank(), 0.62, 20, LEAF.slice(2)) },
  { body: crown(blank(), 8, 6, 6, LEAF, 0.06, 2), glow: sparkle(blank(), 0.82, 20, LEAF.slice(2)) },
];

/** All that it had gathered opens as a flower as big as four plots, and what goes up is gold. */
const bloom = (far: number, long: number, spin: number, t: number, up = 0): Pose => ({
  body: crown(crown(blank(), 12, far, long, LEAF, spin, up), 12, far * 0.55, long * 0.8, GOLD, spin + 1 / 24, up + 2),
  glow: sparkle(sparkle(blank(), t, 58, GOLD.slice(2), 14), Math.min(1, t * 0.8), 34, [SIGNS.flash, SIGNS.spark], 9),
});
const justInTime: Pose[] = [
  {
    glow: star(star(blank(), X, Y - 10, 46, SIGNS.flash, 9), X, Y - 10, 24, SIGNS.spark, 5),
  },
  (() => {
    const { body, glow } = bloom(6, 20, 0, 0.12);
    return {
      body,
      glow: star(glow!, X, Y - 10, 22, SIGNS.spark, 4),
    };
  })(),
  bloom(9, 27, 0.012, 0.28),
  bloom(10, 25, 0.02, 0.44),
  bloom(12, 22, 0.03, 0.6, 1),
  bloom(17, 17, 0.045, 0.74, 3),
  bloom(23, 12, 0.06, 0.87, 5),
  bloom(28, 7, 0.075, 0.96, 7),
];

const SAVED = [1.5, 2, 2, 2.5, 3, 3];
const savedRing: Pose[] = [{ ground: blank() }, ...[33, 25, 16].map((far) => ring(far, 3, [LEAF[4], LEAF[3]]))];
const JUST_IN_TIME = [2, 2, 2.5, 3, 3, 3, 3, 3];
const justInTimeRing = [
  ring(30, 5, [GOLD[4], GOLD[3]]),
  ring(52, 4.5, [GOLD[4], GOLD[3]]),
  ring(70, 3.5, [GOLD[4], GOLD[3]]),
  ring(84, 2.4, [GOLD[4], GOLD[3]]),
  ring(94, 1.4, [GOLD[3]]),
];

const levels = <T>(count: number, draw: (part: number) => T): T[] =>
  Array.from({ length: count }, (_, i) => draw(count > 1 ? i / (count - 1) : 0));

export default {
  pack: 'waking',
  size: SIZE,
  feet: { x: X, y: Y },
  clips: {
    /** One for each part of the way, from the first moment to the last. */
    cracks: tinted(levels(6, cracks), 1),
    wave: tinted(
      levels(9, (t) => ({ team: wave(t) })),
      1.7,
    ),
    /** It comes up, goes past its place and stays there, moving. Backwards, it goes. */
    root: tinted([heap(), arch(12, -1), arch(9, 1), arch(8, 0), arch(9, -1)], [2, 2, 5, 5, 5]),
    tip: tinted([heap(), tip(17, 2), tip(14, 3), tip(13, 0), tip(14, -3)], [2, 2, 5, 5, 5]),
    /** One for each number of petals, from none to all of them. */
    dial: tinted(
      levels(7, (part) => dial(6, Math.round(part * 6))),
      1,
    ),
    patientDial: tinted(
      levels(10, (part) => dial(9, Math.round(part * 9))),
      1,
    ),
    /** Clockwise, from the right. */
    arrow: tinted(around(8).map(arrow), 1),
    petal: { ticks: 1, outline: false, body: [blank().ball(X, Y, 3, 2, LIGHT)] },
    saved: film(saved, { ticks: SAVED, outline: false }),
    savedRing: film(savedRing, { ticks: SAVED.slice(0, 4), outline: false }),
    justInTime: film(justInTime, { ticks: JUST_IN_TIME, outline: false }),
    justInTimeRing: film(justInTimeRing, { ticks: JUST_IN_TIME.slice(0, 5), outline: false }),
    cheer: cheer(blank, X, Y),
  },
} satisfies EntityDrawing;
