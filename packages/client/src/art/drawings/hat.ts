import type { ClipDrawing, EntityDrawing } from '../drawing.ts';
import { SIZE, X, Y, type View } from '../farmer.ts';
import { INK, RAMPS, type Color } from '../palette.ts';
import { wave } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// What the group has won, on top of the hat of always: over its crown or along its brim, and never on the shape that says
// who each one is nor on the band of their colour. With their feet in the same place as the player, and it follows the hat.

const R = RAMPS;
/** The middle of the top of the hat. */
const CX = X - 0.5,
  TOP = Y - 25;
type Point = readonly [x: number, up: number];
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);
const at = ([x, up]: Point): [number, number] => [CX + x, TOP - up];
const EDGE = { edge: INK } as const;
const SIDES = [-1, 1] as const;

class Pen {
  readonly on = blank();
  /** What the night does not touch. */
  readonly glow = blank();
  tube(along: readonly Point[], thick: readonly number[], ramp: readonly Color[], edge = true): this {
    this.on.tube(along.map(at), thick, ramp, edge ? EDGE : {});
    return this;
  }
  ball(place: Point, rx: number, ry: number, ramp: readonly Color[], edge = true): this {
    this.on.ball(...at(place), rx, ry, ramp, edge ? EDGE : {});
    return this;
  }
  rect(x: number, up: number, wide: number, high: number, color: Color): this {
    const [px, py] = at([x, up]);
    this.on.rect(Math.round(px), Math.round(py), wide, high, color);
    return this;
  }
}

/** Those of the queen of the nest. */
function antennae(view: View): Pen {
  const pen = new Pen(),
    ramp = R.tick.slice(1);
  if (view === 'side') {
    for (const [far, tone] of [
      [3, 1],
      [0, 0],
    ] as const) {
      pen.tube(
        [
          [-1 + far, -1],
          [1 + far, 8 - far * 0.4],
          [7 + far, 10 - far * 0.4],
          [9 + far, 5],
        ],
        [1.1, 0.7],
        ramp.slice(0, 4 - tone),
      );
      pen.ball([9 + far, 4.4], 1.8, 1.8, R.tick.slice(2 - tone));
    }
    return pen;
  }
  for (const k of SIDES) {
    pen.tube(
      [
        [2 * k, -1],
        [4 * k, 8],
        [10 * k, 8],
        [9 * k, 2],
      ],
      [1.1, 0.7],
      ramp,
    );
    pen.ball([8.6 * k, 3], 1.8, 1.8, R.tick.slice(2));
  }
  return pen;
}

/** A crown of crust with its points alight, `turn` of the way round their flicker. */
function embers(turn: number): Pen {
  const pen = new Pen();
  [
    [-5.5, 4, 2.9],
    [5.5, 5, 2.9],
    [0, 7, 3.3],
  ].forEach(([x, high, thick], i) => {
    const top = x * 1.3,
      sway = wave(turn + i / 3);
    pen
      .tube(
        [
          [x, -2],
          [top, high],
        ],
        [thick, 1.1],
        R.basalt.slice(1),
      )
      .tube(
        [
          [x * 1.1, 0],
          [top, high],
        ],
        [0.8],
        R.lava.slice(1, 3),
        false,
      );
    const flame: Point[] = [
      [top, high - 1],
      [top + sway * 0.6, high + 1.5],
      [top + sway * 1.4, high + 4 + sway],
    ];
    pen.tube(flame, [1.9, 1.6, 0.4], R.lava.slice(1, 3));
    pen.glow
      .tube(flame.map(at), [1.5, 1.2, 0.3], R.lava.slice(2, 4))
      .tube(flame.slice(0, 2).map(at), [0.7, 0.4], [R.fire[3]]);
  });
  return pen;
}

/** Of ice, like those of whoever wore them. */
function antlers(view: View): Pen {
  const pen = new Pen(),
    ramp = R.shell.slice(2);
  const one = (k: number, x: number, reach: number, tones: readonly Color[]): void => {
    pen
      .tube(
        [
          [x + 2 * k, -2],
          [x + 8 * k * reach, 2],
          [x + 8.5 * k * reach, 12],
        ],
        [1.3, 0.7],
        tones,
      )
      .tube(
        [
          [x + 6 * k * reach, 1],
          [x + 4 * k * reach, 9],
        ],
        [0.9, 0.5],
        tones,
      )
      .tube(
        [
          [x + 8 * k * reach, 4],
          [x + 12.5 * k * reach, 8],
        ],
        [0.8, 0.5],
        tones,
      );
  };
  if (view === 'side') {
    one(1, 2, 0.75, R.shell.slice(1, 4));
    one(-1, 0, 1, ramp);
  } else for (const k of SIDES) one(k, 0, 1, ramp);
  return pen;
}

/** Around the brim, so that the band and the shape are seen over it, and the eyes under it. */
function flowers(): Pen {
  const pen = new Pen();
  for (const x of [-9.5, -5.5, -1.8, 1.8, 5.5, 9.5]) pen.ball([x, -6.8], 1.6, 1.1, R.leaf.slice(1, 4));
  for (const [x, up, isPink] of [
    [-8, -6.6, 1],
    [8, -6.6, 1],
    [-4, -7, 0],
    [4, -7, 0],
    [0, -7.2, 1],
  ]) {
    pen.ball([x, up], 1.9, 1.4, isPink ? R.blossom.slice(1, 4) : R.linen.slice(2));
    pen.rect(x, up, 1, 1, R.straw[3]);
  }
  // And three that have grown out of the crown.
  for (const [x, high, isPink] of [
    [-4.5, 5, 0],
    [4.5, 6, 0],
    [0, 9.5, 1],
  ]) {
    const petals = isPink ? R.blossom.slice(1, 4) : R.linen.slice(2);
    pen.tube(
      [
        [x * 0.5, -2],
        [x * 0.7, high * 0.4],
        [x, high],
      ],
      [0.8],
      R.leaf.slice(1, 4),
    );
    for (const [dx, dy] of [
      [-1.8, 0],
      [1.8, 0],
      [0, 1.7],
      [0, -1.7],
    ])
      pen.ball([x + dx, high + dy], 1.5, 1.4, petals);
    for (const [dx, dy] of [
      [-1.8, 0],
      [1.8, 0],
      [0, 1.7],
      [0, -1.7],
    ])
      pen.ball([x + dx, high + dy], 1.3, 1.2, petals, false);
    pen.ball([x, high], 1.1, 1.1, R.straw.slice(2), false);
  }
  return pen;
}

/** It has sat down, because nothing scared it all the way. */
function crow(view: View): Pen {
  const pen = new Pen(),
    black = R.basalt.slice(1, 4);
  if (view === 'side') {
    pen
      .tube(
        [
          [-8, 0],
          [-2, 3],
        ],
        [0.8, 1.8],
        R.basalt.slice(0, 3),
      )
      .ball([0, 2.6], 4.2, 3.3, black);
    pen
      .ball([3.6, 6.4], 2.7, 2.5, black)
      .rect(6, 7, 3, 1, R.straw[2])
      .rect(6, 6, 2, 1, R.straw[1])
      .rect(4, 8, 1, 1, R.linen[4]);
    return pen;
  }
  pen.ball([0, 2.6], 4.6, 3.6, black);
  if (view === 'back')
    return pen.ball([0, 7], 2.8, 2.5, black).tube(
      [
        [0, 3],
        [0, -2],
      ],
      [1.6, 1.1],
      R.basalt.slice(0, 3),
    );
  pen.ball([0, 7], 2.9, 2.6, black).rect(-2, 8, 1, 1, R.linen[4]).rect(2, 8, 1, 1, R.linen[4]);
  return pen.rect(-0.4, 7, 2, 2, R.straw[2]).rect(-0.4, 5, 1, 1, R.straw[1]);
}

/** Broad, and with its stalk seen along it. Against the wind. */
function feather(view: View): Pen {
  const pen = new Pen(),
    k = view === 'back' ? -1 : 1;
  const along: Point[] =
    view === 'side'
      ? [
          [2, -3],
          [-2, 7],
          [-13, 10],
        ]
      : [
          [5 * k, -3],
          [3 * k, 7],
          [-7 * k, 12],
        ];
  return pen.tube(along, [1, 2.7, 0.6], R.stream.slice(1)).tube(along, [0.45], [R.stream[0]], false);
}

/** A cob that is still in its leaves. */
function husk(): Pen {
  const pen = new Pen();
  for (const [x, high] of [
    [-5, 6],
    [5, 6],
    [-2.6, 9],
    [2.6, 9],
  ])
    pen.tube(
      [
        [x * 0.5, -2],
        [x, high * 0.6],
        [x * 2, high],
      ],
      [1.6, 1.5, 0.4],
      R.leaf.slice(1, 5),
    );
  pen.tube(
    [
      [0, -1],
      [0, 9],
    ],
    [2.5, 1.5],
    R.corn.slice(1),
  );
  return pen;
}

/** One of those of the village, which thinks that this is its nest. */
function hen(view: View): Pen {
  const pen = new Pen(),
    white = R.linen.slice(1);
  if (view === 'side') {
    pen
      .ball([-1, 2.8], 5.3, 3.9, white)
      .tube(
        [
          [-5, 3],
          [-8, 8],
        ],
        [2.1, 0.7],
        white,
      )
      .tube(
        [
          [3, 3],
          [4.6, 8],
        ],
        [2.2, 1.9],
        R.linen.slice(2),
      );
    return pen
      .rect(3, 12, 3, 2, R.heart[2])
      .rect(6, 8, 2, 1, R.straw[2])
      .rect(5, 9, 1, 1, INK)
      .rect(6, 7, 1, 2, R.heart[2]);
  }
  pen.ball([0, 2.8], 5.6, 4, white);
  if (view === 'back')
    return pen
      .ball([0, 8], 2.2, 2.2, white)
      .rect(-0.5, 12, 2, 2, R.heart[2])
      .tube(
        [
          [0, 2],
          [0, 7],
        ],
        [2.6, 1],
        white,
      );
  pen.ball([0, 8], 2.4, 2.4, R.linen.slice(2)).rect(-0.5, 12, 2, 2, R.heart[2]);
  return pen.rect(-1.5, 9, 1, 1, INK).rect(2, 9, 1, 1, INK).rect(0, 8, 1, 1, R.straw[2]).rect(0, 7, 1, 2, R.heart[2]);
}

const still = ({ on }: Pen): ClipDrawing => ({ ticks: 1, body: [on] });
const burning = (): ClipDrawing => {
  const all = [0, 0.25, 0.5, 0.75].map(embers);
  return { ticks: 4, body: all.map(({ on }) => on), glow: all.map(({ glow }) => glow) };
};
type Turns<K extends string> = Record<K | `${K}Front` | `${K}Back`, ClipDrawing>;
/** From the three sides. */
const turns = <const K extends string>(name: K, of: (view: View) => Pen): Turns<K> =>
  ({ [name]: still(of('side')), [`${name}Front`]: still(of('front')), [`${name}Back`]: still(of('back')) }) as Turns<K>;

export default {
  pack: 'guests',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    ...turns('antennae', antennae),
    // The same from any side.
    embers: burning(),
    ...turns('antlers', antlers),
    ...turns('flowers', flowers),
    ...turns('crow', crow),
    ...turns('feather', feather),
    ...turns('husk', husk),
    ...turns('hen', hen),
  },
} satisfies EntityDrawing;
