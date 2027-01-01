import type { ClipDrawing, EntityDrawing } from '../drawing.ts';
import { SIZE, X, Y } from '../farmer.ts';
import { INK, RAMPS, type Color } from '../palette.ts';
import { Sketch } from '../sketch.ts';

// What each guest of the inn carries, over the body of always. Never on the hat, which says who they are; and as they cover
// the back, each one has something there of the colour of the team. With their feet in the same place as the player.

const { root: WOOD, pumpkin: BELLY, linen: LINEN, leaf: LEAF, heart: BLANKET, team: TEAM } = RAMPS;
/** From between the feet, and upwards. */
type Point = readonly [x: number, up: number];
const at = ([x, up]: Point): [number, number] => [X + x, Y - up];
/** What takes the colour of the team, on top of the rest. */
interface Pose {
  body: Sketch;
  team: Sketch;
}
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);
const EDGE = { edge: INK } as const;
const tube = (s: Sketch, along: readonly Point[], thick: readonly number[], ramp: readonly Color[]): Sketch =>
  s.tube(along.map(at), thick, ramp, EDGE);

/** A small guitar: its belly at the hip and its neck over a shoulder. Of its band, what is seen from there. */
function guitar(belly: Point, neck: Point, isFacing: boolean, band: readonly Point[]): Pose {
  const body = blank(),
    team = blank();
  const [x, y] = belly,
    far = Math.hypot(neck[0] - x, neck[1] - y),
    [ux, uy] = [(neck[0] - x) / far, (neck[1] - y) / far];
  const on = (along: number, across = 0): Point => [x + ux * along + uy * across, y + uy * along - ux * across];
  tube(body, [on(4), on(far)], [1.1, 1], WOOD.slice(0, 3));
  tube(body, [on(far - 1), on(far + 3)], [2, 2.3], WOOD.slice(1));
  for (const along of [far - 0.5, far + 2]) for (const k of [-3, 3]) body.dot(...at(on(along, k)), LINEN[3]);
  body.ball(...at(on(4.5)), 4.4, 4.2, BELLY.slice(1, 5), EDGE);
  body.ball(...at(on(-1.5)), 6, 5.6, BELLY.slice(1, 5), EDGE);
  body.ball(...at(on(4)), 3.4, 3, BELLY.slice(2, 5));
  if (isFacing) {
    body.ball(...at(on(1)), 1.9, 1.9, [WOOD[0]]);
    body.tube([at(on(-4)), at(on(4))], [0.45], [LINEN[4]]);
    body.tube([at(on(-4.4, -2)), at(on(-4.4, 2))], [0.7], [WOOD[1]]);
  }
  if (band.length > 0) team.tube(band.map(at), [1.1], TEAM.slice(2));
  return { body, team };
}
/** What goes over the chest: over the clothes, which are of the same colour, it needs its own edge. */
const strap = (...bands: readonly (readonly Point[])[]): Pose => {
  const body = blank(),
    team = blank();
  for (const band of bands) {
    body.tube(band.map(at), [1.1], [INK]);
    team.tube(band.map(at), [0.6], [TEAM[3]]);
  }
  return { body, team };
};

/** A blanket rolled over the shoulders, tied with bands of the colour of the team, and what hangs under it. */
function load(view: 'side' | 'front' | 'back'): Pose {
  const body = blank(),
    team = blank();
  const [left, right] = view === 'side' ? [-19, -6] : [-12, 12],
    middle = (left + right) / 2,
    half = (right - left) / 2;
  if (view === 'front') {
    for (const x of [-9, 9])
      tube(
        body,
        [
          [x, 5],
          [x, 21],
        ],
        [1],
        WOOD.slice(1),
      );
    body.ball(...at([-9, 13]), 4, 5, LEAF.slice(0, 4), EDGE).ball(...at([9, 13]), 4, 5, LINEN.slice(1, 4), EDGE);
  } else {
    const isSide = view === 'side';
    for (const x of [left + 1, right - 1])
      tube(
        body,
        [
          [x, 2],
          [x, isSide ? 20 : 13],
        ],
        [1],
        WOOD.slice(1),
      );
    body.ball(...at([middle, isSide ? 7 : 6]), half, isSide ? 5 : 4, LINEN.slice(1, 4), EDGE);
    if (isSide) body.ball(...at([middle, 13.5]), half, 4.4, LEAF.slice(0, 4), EDGE);
    for (const x of isSide ? [middle] : [-5, 5])
      team.tube([at([x, 2]), at([x, isSide ? 17 : 9])], [0.8], TEAM.slice(1));
  }
  const width = view === 'side' ? half + 0.5 : 15,
    up = view === 'side' ? 20.5 : view === 'back' ? 13 : 22;
  tube(
    body,
    [
      [middle - width, up],
      [middle + width, up],
    ],
    [4, 4],
    BLANKET.slice(0, 4),
  );
  for (const part of view === 'side' ? [-0.35, 0.45] : [-0.72, 0.6]) {
    const [x, y] = at([middle + width * part, up + 4]);
    team.rect(Math.round(x), Math.round(y), 3, 8, TEAM[3]).rect(Math.round(x), Math.round(y) + 6, 3, 2, TEAM[1]);
  }
  return { body, team };
}

const still = ({ body, team }: Pose): ClipDrawing => ({ ticks: 1, body: [body], team: [team] });

export default {
  pack: 'guests',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    guitar: still(guitar([-8, 7], [-15, 25], false, [])),
    guitarFront: still(guitar([8, 6], [-14, 26], false, [])),
    guitarBack: still(
      guitar([-3, 7], [13, 26], true, [
        [-8, 10],
        [-9, 14],
        [-3, 17],
        [5, 17],
      ]),
    ),
    band: still(
      strap([
        [-4, 11],
        [4, 5],
      ]),
    ),
    bandFront: still(
      strap([
        [-5, 11],
        [6, 4],
      ]),
    ),
    load: still(load('side')),
    loadFront: still(load('front')),
    loadBack: still(load('back')),
    straps: still(
      strap([
        [2, 10],
        [2, 4],
      ]),
    ),
    strapsFront: still(
      strap(
        [
          [-4, 10],
          [-4, 4],
        ],
        [
          [4, 10],
          [4, 4],
        ],
      ),
    ),
  },
} satisfies EntityDrawing;
