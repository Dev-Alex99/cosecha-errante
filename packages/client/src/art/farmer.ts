import type { ClipDrawing } from './drawing.ts';
import { INK, RAMPS, type Color } from './palette.ts';
import { shadow, wave } from './parts.ts';
import { Sketch } from './sketch.ts';

// The body of a player. Their clips are in drawings/player.ts, and what they hold, in farmer-things.ts.

export const SIZE = { width: 64, height: 52 };
/** Between the feet. */
export const X = 30,
  Y = 44;
const { straw: STRAW, skin: SKIN, hair: HAIR, linen: LINEN, leather: LEATHER, team: TEAM } = RAMPS;

/** Where they aim: to the right, towards whoever looks or away from them. The left is the right turned over. */
const VIEWS = ['side', 'front', 'back'] as const;
export type View = (typeof VIEWS)[number];
type Point = readonly [x: number, y: number];
/** Two points from between the feet, as text: `-5,0 5,0`. The one of the far foot or hand goes first. */
type Pair = `${number},${number} ${number},${number}`;
export type Held = (sketch: Sketch, x: number, y: number) => void;

export interface Posture {
  /** Pixels that the body goes up, forwards and down. */
  bob?: number;
  lean?: number;
  squash?: number;
  /** How far each foot is and how high, and where the hands are. */
  feet?: Pair;
  hands?: Pair;
  /** How far round its wave the scarf is, and how much wind it gets. */
  scarf?: number;
  wind?: number;
  eyes?: 'open' | 'shut' | 'hurt';
  /** Off its place, or in both hands. */
  hat?: Point | 'hands';
  /** In the near hand. */
  held?: Held;
  /** Its shadow, against the usual one. */
  shade?: number;
}

/** One frame. Its legs go apart, because they walk while the rest does something else. */
export interface Frame {
  ground?: Sketch;
  legs?: Sketch;
  body?: Sketch;
  team?: Sketch;
  mark?: Sketch;
  glow?: Sketch;
}
export const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

const STRAWS = { a: STRAW[0], b: STRAW[1], c: STRAW[2], d: STRAW[3], e: STRAW[4] };
const BAND = { 1: TEAM[0], 2: TEAM[1], 3: TEAM[2] };
const FACES: Readonly<Record<string, Color>> = { q: SKIN[1], r: SKIN[2], s: SKIN[3], H: HAIR[1], h: HAIR[2], k: INK };

const HAT = `
  ......bcccb.......
  ....bcdeeddcb.....
  ....cdeedddcc.....
  ....cddddddcb.....
  ....1333332221....
  .abbcccccccccbba..
  abcddeeeedddddccba
  .abccdddddccccbba.
  ...aabbbbbbbaaa...`;
const FACE: Record<View, string> = {
  front: `
    .HhhhhhhhhhH..
    .HqqqqqqqqqqH.
    .HqrrrrrrrrqH.
    .HrrkrrrrkrrH.
    ..rskrrrrksr..
    ..rrrrqqrrrr..
    ...rrrrrrrr...`,
  side: `
    .HhhhhhhhhhH..
    .HHhqqqqqqqq..
    .HHhqrrrrrrrr.
    .HHhrrrrkrrrs.
    ..Hhrrrrkrrrs.
    ..Hqrrrrrrqr..
    ...qrrrrrrr...`,
  back: `
    .HHHHHHHHHHHH.
    .HhhhhhhhhhhH.
    .HhhhhhhhhhhH.
    .HhhhhhhhhhhH.
    ..HhhhhhhhhH..
    ..HHhhhhhhHH..
    ...HHHHHHHH...`,
};
const EYES: Record<View, readonly number[]> = { front: [4, 9], side: [8], back: [] };

const TEAMS: ReadonlySet<Color> = new Set(TEAM);

/** Parts what takes the colour of the team, and surrounds the rest with ink and the ink with that colour. */
function dressed(body: Sketch, hem: number): Pick<Frame, 'body' | 'team'> {
  body.contour(INK);
  const team = blank();
  const outside = body.pixels.map((color) => color === null);
  body.repaint((color, x, y) => {
    if (!TEAMS.has(color)) return color;
    team.dot(x, y, color);
    return null;
  });
  outside.forEach((empty, at) => {
    const x = at % SIZE.width,
      y = Math.floor(at / SIZE.width);
    // Under the hem there are legs, which another clip may move.
    if (!empty || y >= hem || x === 0 || x === SIZE.width - 1 || y === 0) return;
    if ([at - 1, at + 1, at - SIZE.width, at + SIZE.width].some((near) => outside[near] === false))
      team.dot(x, y, TEAM[3]);
  });
  return { body, team };
}

/** The place of the shape of each player, which the game puts there. */
const badge = (x: number, y: number): Sketch => blank().rect(x, y, 5, 5, INK);

function hatOn(body: Sketch, x: number, y: number): Sketch {
  body.add(blank().stamp(HAT, { ...STRAWS, ...BAND }, x, y), 0, 0, { edge: INK });
  return badge(x + 6, y);
}

const pointsOf = (pair: Pair): Point[] => pair.split(' ').map((one) => one.split(',').map(Number) as [number, number]);

export function farmer(view: View, how: Posture = {}): Frame {
  const { bob = 0, lean = 0, squash = 0, scarf = 0, wind = 0.35, eyes = 'open', hat = [0, 0], held, shade = 1 } = how;
  const feet = pointsOf(how.feet ?? STANDING),
    hands = pointsOf(how.hands ?? (view === 'side' ? HANGING_SIDE : HANGING));
  const side = view === 'side';
  const by = Y - bob,
    waist = X + lean * 0.6;
  const body = blank(),
    legs = blank();

  const tail = (): void => {
    const sx = waist + (view === 'front' ? -5 : -4),
      sy = by - 10 + squash,
      long = 7 * wind + 3;
    for (const [over, late, down] of [
      [0, 0.11, 1.5],
      [1, 0, 0],
    ])
      body.tube(
        [
          [sx, sy + down],
          [sx - long * 0.5, sy + down - 1.5 + 2.6 * wave(scarf + late)],
          [sx - long * 0.9, sy + down + 1.5 - 3 * wave(scarf + 0.14 + late)],
          [sx - long * (1.25 - 0.35 * over), sy + down + 1 + 3 * wave(scarf + 0.3 + late)],
        ],
        [1.5, 0.5],
        over ? TEAM.slice(1) : TEAM.slice(0, 3),
        over ? { edge: INK } : {},
      );
  };
  const arm = (i: 0 | 1, near: boolean): void => {
    const [x, y] = hands[i];
    const from = waist + (i === 0 ? -4.5 : 4.5) * (side ? 0.35 : 1);
    body.tube(
      [
        [from, by - 8.5 + squash],
        [X + x, Y + y],
      ],
      [1.6, 1.5],
      near ? LINEN.slice(1, 4) : LINEN.slice(0, 3),
      near ? { edge: INK } : {},
    );
    body.ball(X + x, Y + y, 1.6, 1.6, SKIN.slice(1));
    if (i === 1) held?.(body, X + x, Y + y);
  };

  if (view !== 'back') tail();
  if (side) arm(0, false);
  if (view === 'back') {
    arm(0, false);
    arm(1, false);
  }

  feet.forEach(([dx, up], i) => {
    const x = X + dx,
      y = Y - up,
      toe = side ? 1 : 0;
    legs.tube(
      [
        [X + dx * 0.65, by - 4 + Math.min(2, squash)],
        [x, y - 2],
      ],
      [1.4, 1.3],
      side && i === 0 ? LEATHER.slice(0, 2) : LEATHER.slice(1),
    );
    legs
      .rect(x - 2 + toe, y - 2, 4, 1, LEATHER[1])
      .rect(x - 1 + toe, y - 2, 2, 1, LEATHER[2])
      .rect(x - 2 + toe, y - 1, 4, 1, LEATHER[0]);
  });
  legs.contour(INK);

  // The tunic, with its hem of the colour of the team.
  const top = by - 11 + squash,
    hem = by - 3 + Math.min(2, squash * 0.5);
  const tunic = blank().poly(
    [
      [waist - 4, top],
      [waist + 4, top],
      [X + 6.5, hem - 1],
      [X + 4, hem],
      [X - 4, hem],
      [X - 6.5, hem - 1],
    ],
    LINEN[2],
  );
  tunic.repaint((_, x, y) =>
    y >= hem - 2 ? (x < X ? TEAM[2] : TEAM[1]) : x - X < -2 ? LINEN[3] : x - X > 3 ? LINEN[1] : LINEN[2],
  );
  body.add(tunic, 0, 0, { edge: INK });
  if (view !== 'back')
    body
      .tube(
        [
          [waist - 4, top + 1],
          [X + 4, hem - 3],
        ],
        [0.7],
        [LEATHER[1]],
      )
      .rect(X + 2, hem - 4, 4, 3, LEATHER[2])
      .rect(X + 2, hem - 4, 4, 1, STRAW[2]);

  const left = Math.round(X - 9 + lean),
    crown = Math.round(by - 24 + squash);
  const face = blank().stamp(FACE[view], FACES, left + 2, crown + 7);
  if (eyes !== 'open')
    for (const eye of EYES[view]) {
      face.dot(left + 2 + eye, crown + 10, SKIN[2]).dot(left + 2 + eye, crown + 11, INK);
      face.dot(left + 1 + eye, crown + 11, INK);
      if (eyes === 'hurt') face.dot(left + 3 + eye, crown + 11, INK).rect(left + 1 + eye, crown + 13, 2, 1, INK);
    }
  body.add(face, 0, 0, { edge: INK });
  body.ball(waist, by - 8.6 + squash, 5.2, 1.8, TEAM, { edge: INK });
  const bare = hat === 'hands';
  if (bare) body.ball(left + 9, crown + 7.5, 6.5, 3.6, HAIR.slice(1), { edge: INK });
  const mark = bare
    ? hatOn(body, X - 9, by - 9 + squash)
    : hatOn(body, left + Math.round(hat[0]), crown - 1 + Math.round(hat[1]));
  if (view === 'back') tail();
  if (view === 'front') arm(0, true);
  if (view !== 'back') arm(1, true);

  return {
    ground: shadow(blank(), X, Y, 9 * shade),
    legs,
    ...dressed(body, hem),
    mark,
  };
}

const STANDING = '-3,0 3,0';
const HANGING = '-6,-7 6,-7';
export const GRIEVING = '-7,-4 7,-4';
const HANGING_SIDE = '-5,-7 2,-7';

/** On the ground, on their back, with the hat beside them. `t` is how much of the way down they have gone. */
export function lying(t: number, { breath = 0, waving = 0 } = {}): Frame {
  const body = blank(),
    legs = blank();
  const y = Y - 4 - (1 - t) * 5;
  body.tube(
    [
      [X - 9, y + 1],
      [X - 13, y + 2.5],
      [X - 15, y + 3],
    ],
    [1.5, 0.6],
    TEAM.slice(0, 3),
  );
  for (const [dy, long] of [
    [1.6, 13],
    [-1, 12],
  ]) {
    legs.tube(
      [
        [X + 5, y + dy * 0.6],
        [X + long, y + dy],
      ],
      [1.5, 1.4],
      LEATHER.slice(1),
    );
    legs.rect(X + long, y + dy - 3, 2, 4, LEATHER[1]).rect(X + long + 1, y + dy - 3, 1, 4, LEATHER[0]);
  }
  legs.contour(INK);
  body.ball(X + 1, y - 0.5 - breath * 0.5, 6.5, 3.6 + breath * 0.5, LINEN.slice(1, 4), { edge: INK });
  body.rect(X + 5, y - 3, 2, 6, TEAM[2]).rect(X + 1, y - 3, 1, 6, LEATHER[1]);
  // The head, with its hair behind and its eyes shut.
  body.ball(X - 8, y - 1, 4.6, 4.4, HAIR, { edge: INK });
  body.ball(X - 6.6, y - 1.4, 3.8, 3.7, SKIN.slice(1), {});
  body.rect(X - 7, y - 4, 1, 2, INK).rect(X - 7, y - 0.5, 1, 2, INK);
  body.tube(
    [
      [X - 3, y - 4],
      [X - 3, y + 2.4],
    ],
    [1.5],
    TEAM,
    { edge: INK },
  );
  body
    .tube(
      [
        [X - 1, y - 1],
        [X + 1, y - 2 - waving * 7],
      ],
      [1.5],
      LINEN.slice(1, 4),
      { edge: INK },
    )
    .ball(X + 1, y - 2.6 - waving * 7, 1.6, 1.6, SKIN.slice(1));
  const fly = 1 - t;
  const mark = hatOn(body, X - 27 + fly * 6, Y - 9 - fly * 12);
  return { ground: shadow(blank(), X - 2, Y, 14), legs, ...dressed(body, Y - 1), mark };
}

type Times = Omit<ClipDrawing, 'ground' | 'legs' | 'body' | 'team' | 'mark' | 'glow'>;
const LAYERS = ['ground', 'legs', 'body', 'team', 'mark', 'glow'] as const;
export function film(frames: readonly Frame[], times: Times): ClipDrawing {
  const layers = LAYERS.flatMap((layer) =>
    frames.some((frame) => frame[layer]) ? [[layer, frames.map((frame) => frame[layer] ?? blank())] as const] : [],
  );
  return { ...times, ...Object.fromEntries(layers) };
}

/** The same thing seen from the three sides: `walk`, `walkFront` and `walkBack`. */
export function seen<N extends string>(name: N, frames: (view: View) => readonly Posture[], times: Times) {
  const from = (view: View): ClipDrawing =>
    film(
      frames(view).map((how) => farmer(view, how)),
      times,
    );
  return {
    [name]: from('side'),
    [`${name}Front`]: from('front'),
    [`${name}Back`]: from('back'),
  } as Record<N | `${N}Front` | `${N}Back`, ClipDrawing>;
}

/** What the whole body does in a frame, and where the hands are from the side, from the front and from behind. */
type Gesture = Omit<Posture, 'hands'> & { hands: `${Pair} | ${Pair} | ${Pair}` };
export const gesture = <N extends string>(name: N, ticks: readonly number[], frames: readonly Gesture[]) =>
  seen(
    name,
    (view) =>
      frames.map(({ hands, lean = 0, feet, hat, ...how }, i) => ({
        ...how,
        scarf: i * 0.21,
        lean: view === 'side' ? lean : 0,
        // From the front or from behind, who leans gets lower or higher.
        squash: (how.squash ?? 0) + (view === 'front' ? Math.max(0, lean) * 0.4 : 0),
        feet: view === 'side' ? (feet ?? BRACED) : STANDING,
        hat: hat ?? [0, 0],
        hands: hands.split(' | ')[VIEWS.indexOf(view)] as Pair,
      })),
    { ticks },
  );
export const BRACED = '-5,0 5,0';
