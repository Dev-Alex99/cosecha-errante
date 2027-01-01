import type { ClipDrawing } from '../drawing.ts';
import { INK, RAMPS, type Color, type Ramp } from '../palette.ts';
import { shadow } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// Those who come back to the village. They are as big as a player, but none wears their hat, nor a colour of the team: a
// mason with a beard, a child, a baker with her kerchief, a miller with a cap and the innkeeper with her bun.

export const SIZE = { width: 56, height: 56 };
export const X = 28,
  Y = 46;
const { skin: SKIN, linen: LINEN, leather: LEATHER, ash: ASH, root: WOOD } = RAMPS;
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

type Point = readonly [x: number, y: number];
export interface Posture {
  /** Pixels that the body goes up, forwards and down. */
  bob?: number;
  lean?: number;
  squash?: number;
  /** From between the feet: how far each foot is and how high, and where the hands are. The far one goes first. */
  feet?: readonly [Point, Point];
  hands?: readonly [Point, Point];
  shut?: boolean;
  /** The angle of what they work with, in turns from straight up. None if they hold nothing. */
  tool?: number;
  /** On their back. */
  sack?: boolean;
}

export interface Looks {
  /** From the feet to the neck, and half of what they are across. */
  tall: number;
  wide: number;
  coat: Ramp;
  apron: Ramp | null;
  hair: Ramp;
  skin: Ramp;
  /** What they wear on their head, and what grows on their face. */
  head: (on: Sketch, x: number, y: number, side: boolean) => void;
  beard?: true;
  small?: true;
}

const kerchief =
  (ramp: Ramp) =>
  (on: Sketch, x: number, y: number, side: boolean): void => {
    on.ball(x, y - 2.5, 7.6, 5.4, ramp, { edge: INK });
    on.rect(x - 6, y + 1, 12, 1, ramp[0]);
    // The knot, behind if they are seen from the side.
    if (side) on.ball(x - 7, y + 1.5, 2.2, 1.5, ramp, { edge: INK }).ball(x - 8.5, y + 4, 1.3, 2, ramp, { edge: INK });
  };
const cap =
  (ramp: Ramp) =>
  (on: Sketch, x: number, y: number, side: boolean): void => {
    on.ball(x - (side ? 1 : 0), y - 2.6, 7.4, 4.6, ramp, { edge: INK });
    if (side) on.rect(x + 3, y - 0.5, 7, 2, ramp[1]).rect(x + 3, y + 1, 7, 1, INK);
    else on.rect(x - 5, y, 10, 2, ramp[1]).rect(x - 5, y + 2, 10, 1, INK);
    on.rect(x - 1, y - 8, 2, 1, ramp[2]);
  };
const mop =
  (ramp: Ramp) =>
  (on: Sketch, x: number, y: number): void => {
    on.ball(x, y - 0.5, 6.4, 4, ramp, { edge: INK });
    for (const [dx, dy, tip] of [
      [-3, -4, -7],
      [-1, -7, -2],
      [2, -6, 5],
    ] as const)
      on.tube(
        [
          [x + dx, y - 3],
          [x + tip, y + dy - 1],
        ],
        [1.8, 0.5],
        ramp,
        { edge: INK },
      );
    on.ball(x, y - 0.5, 5.6, 3.4, ramp);
  };

const bun =
  (ramp: Ramp) =>
  (on: Sketch, x: number, y: number, side: boolean): void => {
    on.ball(x - (side ? 2 : 0), y - 7, 3.4, 3, ramp, { edge: INK });
    on.ball(x, y - 1.5, 6.8, 3.6, ramp, { edge: INK });
    on.rect(x - 6, y - 1, 12, 1, RAMPS.straw[3]);
  };

export const LOOKS = {
  mason: {
    tall: 12.5,
    wide: 8,
    coat: RAMPS.hide.slice(0, 5),
    apron: LEATHER,
    hair: RAMPS.silk,
    skin: SKIN,
    head: cap(RAMPS.basalt.slice(1)),
    beard: true,
  },
  child: {
    tall: 7,
    wide: 5,
    coat: RAMPS.leaf.slice(0, 4),
    apron: null,
    hair: RAMPS.pumpkin.slice(0, 4),
    skin: SKIN,
    head: mop(RAMPS.pumpkin.slice(0, 4)),
    small: true,
  },
  baker: {
    tall: 11,
    wide: 8.4,
    coat: RAMPS.blossom.slice(0, 4),
    apron: LINEN.slice(1),
    hair: ASH.slice(2),
    skin: SKIN,
    head: kerchief(RAMPS.heart.slice(1, 4)),
  },
  miller: {
    tall: 14,
    wide: 5.8,
    coat: RAMPS.pumpkin.slice(0, 4),
    apron: null,
    hair: RAMPS.hair,
    skin: [SKIN[0], SKIN[0], SKIN[1], SKIN[2]],
    head: cap(LINEN.slice(1)),
  },
  innkeeper: {
    tall: 12,
    wide: 8.6,
    coat: RAMPS.stream,
    apron: LINEN.slice(1),
    hair: RAMPS.hair,
    skin: SKIN,
    head: bun(RAMPS.hair),
  },
} as const satisfies Record<string, Looks>;
export type Who = keyof typeof LOOKS;

const STANDING: NonNullable<Posture['feet']> = [
  [-3, 0],
  [3, 0],
];

export interface Frame {
  ground: Sketch;
  body: Sketch;
}

/** One of them, to the right (`side`) or towards whoever looks. */
export function neighbour(who: Who, side: boolean, how: Posture = {}): Frame {
  const looks: Looks = LOOKS[who];
  const { bob = 0, lean = 0, squash = 0, shut = false, tool, sack = false } = how;
  const { tall, wide, coat, apron, hair, skin, small = false } = looks;
  const feet = how.feet ?? STANDING;
  const reach = wide - 0.5,
    low = -tall * 0.55;
  const hands =
    how.hands ??
    (side
      ? ([
          [-3, low],
          [3, low],
        ] as const)
      : ([
          [-reach, low],
          [reach, low],
        ] as const));
  const by = Y - bob,
    top = by - tall + squash,
    hem = by - 3 + squash * 0.4,
    waist = X + lean * 0.6;
  const body = blank();

  const arm = (i: 0 | 1, near: boolean): void => {
    const [x, y] = hands[i];
    const from = waist + (i === 0 ? -1 : 1) * (side ? 1.5 : wide * 0.65);
    if (i === 1 && tool !== undefined) hammer(body, X + x, Y - bob + y, tool);
    body.tube(
      [
        [from, top + 3],
        [X + x, Y - bob + y],
      ],
      [small ? 1.4 : 1.9, 1.5],
      near ? coat.slice(1) : coat.slice(0, 3),
      near ? { edge: INK } : {},
    );
    body.ball(X + x, Y - bob + y, 1.7, 1.7, skin.slice(1), near ? { edge: INK } : {});
  };

  if (sack)
    body.ball(waist - 7, top + 2, 6.6, 7.4, LINEN.slice(1, 4), { edge: INK }).tube(
      [
        [waist - 4, top - 4],
        [waist - 2, top - 7],
      ],
      [1.6, 2.2],
      LINEN.slice(2),
      { edge: INK },
    );
  if (side) arm(0, false);
  feet.forEach(([dx, up], i) => {
    const x = X + dx,
      y = Y - up;
    body.tube(
      [
        [X + dx * 0.6, by - 4],
        [x, y - 2],
      ],
      [1.6, 1.5],
      side && i === 0 ? LEATHER.slice(0, 2) : LEATHER,
    );
    body.rect(x - 2 + (side ? 1 : 0), y - 2, 4, 2, LEATHER[1]).rect(x - 2 + (side ? 1 : 0), y - 1, 4, 1, LEATHER[0]);
  });

  const cut = (dx: number, w: number): Point[] => [
    [waist + dx - w * 0.7, top],
    [waist + dx + w * 0.7, top],
    [X + dx + w, (top + hem) / 2 + 1],
    [X + dx + w * 0.8, hem],
    [X + dx - w * 0.8, hem],
    [X + dx - w, (top + hem) / 2 + 1],
  ];
  const shaded =
    (ramp: Ramp, w: number) =>
    (_: Color, x: number): Color => {
      const n = (x - X) / w;
      return ramp[n < -0.35 ? ramp.length - 1 : n > 0.45 ? 1 : Math.max(1, ramp.length - 2)];
    };
  body.add(blank().poly(cut(0, wide), coat[1]).repaint(shaded(coat, wide)), 0, 0, { edge: INK });
  if (apron) {
    const off = side ? wide * 0.35 : 0;
    const inside = blank()
      .poly(
        [
          [waist + off - wide * 0.45, top + 3],
          [waist + off + wide * 0.45, top + 3],
          [X + off + wide * 0.55, hem],
          [X + off - wide * 0.55, hem],
        ],
        apron[1],
      )
      .repaint(shaded(apron, wide));
    body.add(inside);
    body.rect(X - wide * 0.8, (top + hem) / 2, wide * 1.6, 1, apron[0]);
  }

  // The head, a bit big, as those of the players.
  const hx = Math.round(waist + lean * 0.4 + (side ? 1 : 0)),
    hy = Math.round(top - (small ? 4 : 5));
  const face = small ? 5.6 : 6.2;
  body.ball(hx, hy, face + 0.6, face, hair, { edge: INK });
  body.ball(hx + (side ? 1.6 : 0), hy + 1, side ? 4.8 : 5.2, 4.8, skin.slice(1), {});
  if (side) body.rect(hx + 6, hy + 1, 1, 2, skin[2]);
  else body.rect(hx - 5, hy + 3, 1, 1, RAMPS.blossom[2]).rect(hx + 4, hy + 3, 1, 1, RAMPS.blossom[2]);
  if (looks.beard) {
    body.ball(hx + (side ? 2.6 : 0), hy + 5.6, side ? 4.4 : 5.2, 3.2, hair.slice(1), { edge: hair[0] });
    body.rect(hx + (side ? 4 : -2), hy + 4, 3, 1, hair[0]);
  }
  looks.head(body, hx, hy - 3, side);
  // Over everything, so that it is always known where they look.
  const eyes = side ? [3] : [-3, 2];
  for (const eye of eyes) body.rect(hx + eye, hy + (shut ? 2 : 1), 1, shut ? 1 : 2, INK);
  if (!side) arm(0, true);
  arm(1, true);
  return { ground: shadow(blank(), X, Y, wide + 2), body: body.contour(INK) };
}

/** Its handle goes out of the hand towards `turn`. */
function hammer(on: Sketch, x: number, y: number, turn: number): void {
  const angle = (turn - 0.25) * Math.PI * 2,
    [c, s] = [Math.cos(angle), Math.sin(angle)];
  const at = (far: number, across = 0): [number, number] => [x + c * far - s * across, y + s * far + c * across];
  on.tube([at(-2), at(8)], [0.9], WOOD.slice(1), { edge: INK });
  on.tube([at(9, -3.4), at(9, 3.4)], [2.3], ASH.slice(1), { edge: INK });
}

export const film = (frames: readonly Frame[], times: Pick<ClipDrawing, 'ticks' | 'loop'>): ClipDrawing => ({
  ...times,
  ground: frames.map(({ ground }) => ground),
  body: frames.map(({ body }) => body),
});

const walk = (who: Who, more: Posture = {}): ClipDrawing => {
  const small = who === 'child',
    far = small ? 4 : 5;
  const steps: [Point, Point][] = [
    [
      [-far, 0],
      [far, 0],
    ],
    [
      [-1, 2],
      [1, 0],
    ],
    [
      [far, 0],
      [-far, 0],
    ],
    [
      [1, 0],
      [-1, 2],
    ],
  ];
  const { tall } = LOOKS[who];
  return film(
    steps.map((feet, i) =>
      neighbour(who, true, {
        feet,
        bob: i % 2 ? (small ? 3 : 1) : 0,
        lean: 1,
        hands: [
          [i === 0 ? 4 : i === 2 ? -5 : -1, -tall * 0.55],
          [i === 0 ? -4 : i === 2 ? 5 : 1, -tall * 0.55],
        ],
        ...more,
      }),
    ),
    { ticks: small ? 3 : 4.5, loop: true },
  );
};
const stand = (who: Who): ClipDrawing =>
  film(
    [neighbour(who, false), neighbour(who, false, { squash: 1 }), neighbour(who, false, { squash: 1, shut: true })],
    {
      ticks: [26, 22, 4],
      loop: true,
    },
  );
const cheer = (who: Who): ClipDrawing => {
  const { tall, wide } = LOOKS[who];
  const up = (far: number): Posture['hands'] => [
    [-wide - far, -tall - 9 + far],
    [wide + far, -tall - 9 + far],
  ];
  return film(
    [
      neighbour(who, false, { squash: 2 }),
      ...[3, 6, 2].map((bob, i) =>
        neighbour(who, false, {
          bob,
          hands: up(i % 2),
          shut: true,
          feet: [
            [-3, bob * 0.8],
            [3, bob * 0.8],
          ],
        }),
      ),
    ],
    { ticks: [3, 2, 4, 2], loop: true },
  );
};
/** The blow lands at the start of its third frame. */
const hammers = (who: Who): ClipDrawing => {
  const { tall } = LOOKS[who];
  const braced: NonNullable<Posture['feet']> = [
    [-4, 0],
    [4, 0],
  ];
  return film(
    [
      neighbour(who, true, {
        feet: braced,
        lean: -1,
        tool: 0.02,
        hands: [
          [2, -tall],
          [3, -tall - 7],
        ],
      }),
      neighbour(who, true, {
        feet: braced,
        lean: 1,
        tool: 0.14,
        hands: [
          [4, -tall + 1],
          [7, -tall - 2],
        ],
      }),
      neighbour(who, true, {
        feet: braced,
        lean: 2.5,
        squash: 1,
        tool: 0.27,
        hands: [
          [6, -tall + 4],
          [8, -tall + 4],
        ],
      }),
      neighbour(who, true, {
        feet: braced,
        lean: 1.5,
        tool: 0.2,
        hands: [
          [5, -tall + 3],
          [8, -tall + 1],
        ],
      }),
    ],
    { ticks: [6, 1.5, 4, 3.5], loop: true },
  );
};

export const clipsOf = (who: Who) => ({ walk: walk(who), stand: stand(who), cheer: cheer(who) });
export const WORK = { mason: hammers('mason'), miller: hammers('miller'), sack: walk('miller', { sack: true }) };
