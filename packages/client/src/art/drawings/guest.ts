import type { ClipDrawing, EntityDrawing } from '../drawing.ts';
import { SIZE, X, Y } from '../farmer.ts';
import { INK, RAMPS, type Color } from '../palette.ts';
import { wave } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// What each guest of the inn carries, over the body of always. Never on the hat, which says who they are; and as they cover
// the back, each one has something there of the colour of the team. With their feet in the same place as the player.

const {
  root: WOOD,
  pumpkin: BELLY,
  linen: LINEN,
  leaf: LEAF,
  heart: BLANKET,
  shell: WOOL,
  silk: BRICK,
  team: TEAM,
} = RAMPS;
const COPPER = [BELLY[0], ...BRICK];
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

/** A crook that is taller than its owner, with a ribbon. */
function crook(pose: Pose, foot: number, lean: number, flip: number): Pose {
  const top = foot + lean;
  tube(
    pose.body,
    [
      [foot, 1],
      [top, 32],
    ],
    [1, 1.1],
    WOOD.slice(1),
  );
  tube(
    pose.body,
    [
      [top, 31],
      [top, 41],
      [top + 10 * flip, 41],
      [top + 9 * flip, 33],
    ],
    [1.3, 1.2],
    WOOD.slice(1),
  );
  pose.team.tube([at([top - 2, 27]), at([top + 2, 28])], [1.1], TEAM.slice(2));
  pose.team.tube([at([top + flip, 27]), at([top + 3 * flip, 22])], [0.8, 0.5], TEAM.slice(1));
  return pose;
}
/** Curls of wool: `x, up, radius`. */
function fleece(pose: Pose, curls: readonly (readonly [number, number, number])[]): Pose {
  for (const [x, up, r] of curls) pose.body.ball(...at([x, up]), r, r * 0.92, WOOL.slice(1, 5), EDGE);
  for (const [x, up, r] of curls) pose.body.ball(...at([x, up]), r - 0.4, r * 0.8, WOOL.slice(1, 5));
  return pose;
}
const none = (): Pose => ({ body: blank(), team: blank() });

/** A ladle as tall as they are, from one side to the other: its bowl is over a shoulder and its end, by the other hip. */
function ladle({ body, team }: Pose, end: Point, bowl: Point): void {
  const k = Math.sign(end[0] - bowl[0]);
  tube(body, [end, [bowl[0] + 2 * k, bowl[1] - 3]], [1.3, 1.2], WOOD.slice(1));
  body.ball(...at(bowl), 6.6, 5.6, BELLY.slice(1), EDGE);
  body.ball(...at([bowl[0], bowl[1] + 1.8]), 5, 2.9, [WOOD[0]]);
  body.ball(...at([bowl[0], bowl[1] + 0.8]), 3.6, 1.3, [WOOD[1]]);
  team.tube([at([end[0] - 2 * k, end[1] + 2]), at([end[0] - 4 * k, end[1] + 4])], [1.7], TEAM.slice(1));
}
/** A little cloud of what is in the pot, which goes up and gets thin. */
function steam(body: Sketch, x: number, up: number, turn: number): void {
  for (const late of [0, 0.5]) {
    const far = (turn + late) % 1,
      size = 3.1 - 1.7 * far;
    body.ball(...at([x + 1.5 * wave(far * 0.8), up + 2 + 11 * far]), size + 0.5, size, LINEN.slice(2));
    body.ball(...at([x - 2 + 1.5 * wave(far * 0.8), up + 11 * far]), size * 0.7, size * 0.6, LINEN.slice(2));
  }
}
/** What they eat from, always on the fire. Neither its steam nor the ladle go over their hat. */
function pot(view: 'side' | 'front' | 'back', turn: number): Pose {
  const pose = none(),
    { body, team } = pose;
  const [x, up, rx, ry] = view === 'side' ? [-12, 8, 7.5, 6.5] : view === 'back' ? [1, 8, 10, 7] : [0, 8, 13, 7];
  if (view === 'side') steam(body, x - 5, up + ry + 1, turn);
  else if (view === 'back') steam(body, 13, up + ry, turn);
  else steam(body, -14, up + ry, turn);
  if (view === 'side') ladle(pose, [-2, 3], [-13, 31]);
  else if (view === 'front') ladle(pose, [-13, 2], [14, 29]);
  for (const k of view === 'side' ? [-1] : [-1, 1])
    tube(
      body,
      [
        [x + k * (rx - 1), up + 3],
        [x + k * (rx + 3.5), up + 3],
        [x + k * (rx + 3), up - 1],
      ],
      [0.9],
      WOOD.slice(0, 3),
    );
  body.ball(...at([x, up]), rx, ry, COPPER, EDGE);
  body.ball(...at([x, up + ry - 1]), rx * 0.8, 1.7, [BELLY[0]], EDGE);
  body.ball(...at([x, up + ry - 1]), rx * 0.66, 1, BELLY.slice(3));
  team.tube([at([x - rx * 0.8, up - 1.5]), at([x, up - 3]), at([x + rx * 0.8, up - 1.5])], [1], TEAM.slice(1));
  if (view === 'back') ladle(pose, [13, 2], [-14, 28]);
  return pose;
}
/** A checked cloth tied behind their neck: under the chin, with skin over it, or it would be a beard. */
function napkin(isSide: boolean): Pose {
  const { body, team } = none();
  const [left, right] = isSide ? [0, 5] : [-4, 4];
  for (let up = 8; up >= 5; up--) {
    const inside = 8 - up > 2 ? 1 : 0;
    for (let x = left + inside; x <= right - inside; x++)
      body.dot(...at([x, up]), (Math.floor((x - left) / 2) + Math.floor((8 - up) / 2)) % 2 ? LINEN[3] : BLANKET[2]);
  }
  return { body: body.contour(INK), team };
}
const boils = (view: 'side' | 'front' | 'back'): ClipDrawing => {
  const all = [0, 0.25, 0.5, 0.75].map((turn) => pot(view, turn));
  return { ticks: 5, body: all.map(({ body }) => body), team: all.map(({ team }) => team) };
};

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
    crook: still(
      fleece(crook(none(), -9, -3, -1), [
        [-6, 9, 4.6],
        [-7, 5, 3.8],
      ]),
    ),
    crookFront: still(crook(none(), -9, -3, -1)),
    crookBack: still(
      crook(
        fleece(none(), [
          [-6, 9, 4],
          [0, 10, 4.5],
          [6, 9, 4],
          [-4, 6, 3.6],
          [4, 6, 3.6],
          [0, 5, 3.6],
        ]),
        8,
        3,
        1,
      ),
    ),
    fleece: still(
      fleece(none(), [
        [-4, 9, 2.8],
        [-5, 6, 2.6],
      ]),
    ),
    fleeceFront: still(
      fleece(none(), [
        [-7, 9, 3],
        [7, 9, 3],
        [-7.5, 6, 2.4],
        [7.5, 6, 2.4],
      ]),
    ),
    pot: boils('side'),
    potFront: still(pot('front', 0)),
    potBack: boils('back'),
    napkin: still(napkin(true)),
    napkinFront: still(napkin(false)),
  },
} satisfies EntityDrawing;
