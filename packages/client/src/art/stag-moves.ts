import type { ClipDrawing } from './drawing.ts';
import { INK, RAMPS, SIGNS } from './palette.ts';
import { film } from './parts.ts';
import { dice, type P } from './rock.ts';
import { stag, type Stag, type Whole } from './stag.ts';
import { stagPen } from './stag-snow.ts';

// What the White Hunger does with its mane and also without it: its steps, its hooves, its teeth and its breath.

const { snow: SNOW, ice: ICE } = RAMPS;
export const WHITE = SIGNS.spark;
/** Some moments of a turn, each one with its own pose. */
export const turns = <T>(count: number, pose: (turn: number, i: number) => T): T[] =>
  Array.from({ length: count }, (_, i) => pose(i / count, i));
/** The same frames, over and over: they cost nothing more. */
export const again = <T>(list: readonly T[], times: number): T[] => Array.from({ length: times }, () => list).flat();

/** Two steps: six frames, and its weight falls twice. */
export const walks = (look: Stag): ClipDrawing =>
  film(
    turns(6, (turn, i) =>
      stag({ ...look, turn, step: turn, up: i % 3 === 1 ? 1.5 : 0, head: [i % 3 === 2 ? 2 : 0, i % 3 ? -1 : 1] }),
    ),
    { ticks: 6, loop: true },
  );
/** With nowhere to go: its breath goes in and out of its ribs, and the wind does not stop. */
export const rests = (look: Stag): ClipDrawing =>
  film(
    turns(6, (turn, i) => stag({ ...look, turn, head: [0, [0, 0, 1, 2, 2, 1][i]] })),
    { ticks: 6, loop: true },
  );

/** On its hind legs, with its hooves in the air for long enough to be seen, and all of its weight down. */
export const rears = (look: Stag): ClipDrawing => {
  const high: Stag = { ...look, rears: 1, jaw: 0.8, lit: 1, looks: 0.04, eyes: WHITE };
  const down: Stag = { ...look, lean: 1.3, up: -6, head: [8, 16], jaw: 0.7, wind: -1, lit: 1, eyes: WHITE };
  return film(
    [
      stag({ ...look, up: -4, lean: -0.6, head: [-3, 8], turn: 0.1, lit: 0.6 }),
      stag({ ...look, rears: 0.55, jaw: 0.4, turn: 0.25, lit: 0.8, eyes: WHITE }),
      stag({ ...high, turn: 0.4 }),
      stag({ ...high, turn: 0.6, rears: 1.06 }),
      stag({ ...high, turn: 0.8, rears: 1.12 }),
      falls(stag({ ...down, turn: 0 })),
      stag({ ...down, turn: 0.2 }),
      stag({ ...look, up: -2, lean: 0.5, head: [3, 7], turn: 0.5 }),
    ],
    { ticks: [4, 5, 7, 7, 7, 3, 9, 12], impact: 5 },
  );
};

/** Its neck goes back, and all of it ahead with its mouth open. */
export const bites = (look: Stag): ClipDrawing => {
  const back: Stag = { ...look, lean: -1.2, up: -2, head: [-15, -8], looks: 0.03, jaw: 1, lit: 1, eyes: WHITE };
  const ahead: Stag = { ...look, lean: 1.8, up: -3, head: [15, 12], looks: -0.02, wind: -1, lit: 1, eyes: WHITE };
  return film(
    [
      stag({ ...look, lean: -0.5, head: [-6, -3], jaw: 0.5, turn: 0.1 }),
      stag({ ...back, turn: 0.3 }),
      stag({ ...back, turn: 0.5 }),
      stag({ ...back, turn: 0.7 }),
      stag({ ...ahead, jaw: 1, turn: 0.8 }),
      stag({ ...ahead, jaw: 0.05, turn: 0.95 }),
      stag({ ...look, lean: 0.6, head: [5, 5], turn: 0.2 }),
    ],
    { ticks: [5, 8, 8, 7, 4, 8, 12], impact: 4 },
  );
};

/** It takes in all the cold there is, its mane goes with it, and lets it out over the ground. `ticks`: how long it takes. */
export const breathes = (look: Stag, ticks: number, isFood = false): ClipDrawing => {
  const full: Stag = { ...look, wind: 1, head: [-9, -14], looks: 0.12, jaw: 1, lit: 1, isFood };
  const out: Stag = { ...look, wind: -1, head: [9, 10], lean: 1, jaw: 1, lit: 0.5, eyes: WHITE };
  const taking = turns(4, (turn) => stag({ ...full, inhales: 1, turn }));
  // At the end it is about to burst.
  const tense = turns(2, (turn) =>
    stag({ ...full, head: [-12, -16], looks: 0.14, inhales: 1, turn: turn + 0.2, eyes: WHITE }),
  );
  const long = (ticks - 11 - 16) / 8;
  return film(
    [
      stag({ ...look, wind: -0.2, head: [-3, -6], looks: 0.04, jaw: 0.4, turn: 0.2 }),
      stag({ ...full, head: [-6, -10], looks: 0.08, wind: 0.6, inhales: 0.5, turn: 0.5, lit: 0.7 }),
      ...again(taking, 2),
      ...again(tense, 2),
      ...turns(3, (turn) => (isFood ? gulps(look, turn) : stag({ ...out, exhales: 1, turn }))),
      stag({ ...look, wind: -0.5, head: [4, 6], jaw: 0.3, turn: 0.4 }),
    ],
    { ticks: [5, 6, ...again([long], 8), 4, 4, 4, 4, 6, 6, 6, 12], impact: 14 },
  );
};
/** All that it has taken goes down its neck, and is seen in its belly. */
const gulps = (look: Stag, turn: number): Whole =>
  stag({
    ...look,
    head: [-2 + turn * 4, -12 + turn * 14],
    looks: 0.12 - turn * 0.1,
    jaw: 0.4 - turn * 0.3,
    gold: 1,
    turn,
    eyes: WHITE,
  });

/** Its breath cut short: on its knees, with all its light in its belly and its mane down. This is when to hit it. */
export const chokes = (look: Stag): ClipDrawing =>
  film(
    turns(4, (turn, i) =>
      stag({
        ...look,
        turn,
        wind: 0,
        kneels: 0.55,
        mane: Math.min(0.75, look.mane ?? 1),
        gold: i % 2 ? 1 : 0.86,
        head: i % 2 ? [-3, 22] : [-7, 27],
        looks: i % 2 ? 0.02 : -0.05,
        jaw: i % 2 ? 1 : 0.35,
        lit: 0.05,
      }),
    ),
    { ticks: 5, loop: true },
  );

/** What so much weight leaves in the air when it falls. */
export function falls(pose: Whole): Whole {
  const pen = stagPen(pose.glow);
  for (const [i, dx] of [0, 9].entries())
    for (const [wide, color] of [
      [4, ICE[3]],
      [1.8, SNOW[4]],
    ] as const)
      pen.tube(
        [
          [26 + dx, -98 + i * 6],
          [54 + dx, -72],
          [44 + dx, -14],
          [24 + dx, -4],
        ],
        [0.3, wide * 0.6, wide, 0.5],
        [color],
      );
  return pose;
}

/** Pieces of its ice that fly off it. `t`: how far they are, from 0 to 1. */
export function shatters(pose: Whole, t: number, count = 24): Whole {
  const pen = stagPen(pose.body);
  for (let i = 0; i < count; i++) {
    const a = (dice(i, 1) * 1.9 - 1.45) * Math.PI * 0.72;
    const far = 18 + (1 - (1 - t) ** 2) * (22 + dice(i, 5) * 62);
    const at: P = [4 + Math.cos(a) * far * 1.1, -56 + Math.sin(a) * far * 0.8 + t * t * 44 - 10 * t];
    if (at[1] > 0) continue;
    shard(pen, at, (3 + dice(i, 6) ** 2 * 9) * (1 - t * 0.4), dice(i, 8) + t * (dice(i, 9) - 0.5) * 2);
  }
  return pose;
}
/** A splinter: its side in the light, the other one and its edge. `turn`: where its point looks. */
export function shard(pen: ReturnType<typeof stagPen>, [x, y]: P, long: number, turn: number, wide = 0.34): void {
  const [c, s] = [Math.cos(turn * Math.PI * 2), Math.sin(turn * Math.PI * 2)];
  const go = (u: number, v: number): P => [x + (u * c - v * s) * long, y + (u * s + v * c) * long];
  pen
    .poly([go(-0.7, 0), go(0, -wide), go(1, 0), go(0, wide)], ICE[2], { edge: INK })
    .poly([go(-0.7, 0), go(0, -wide), go(1, 0)], ICE[4])
    .poly([go(-0.7, 0), go(0, wide * 0.1), go(1, 0), go(0, -wide * 0.35)], ICE[3]);
}

/** Its own ice shuts around it, from the ground up: blades that lean on it. `t`: how much. `gleam`: what goes by over them. */
export function shut(pose: Whole, t: number, gleam: number): Whole {
  const pen = stagPen(pose.body);
  const blades = [
    [-40, 34, -0.19],
    [36, 40, 0.16],
    [-24, 56, -0.1],
    [24, 58, 0.09],
    [-46, 20, -0.3],
    [47, 24, 0.27],
    [2, 50, 0.02],
    [-13, 34, -0.05],
    [16, 30, 0.07],
  ] as const;
  for (const [i, [x, tall, lean]] of blades.entries()) {
    const high = tall * t * (0.92 + dice(i, 12) * 0.16);
    if (high < 5) continue;
    shard(pen, [x + lean * high * 1.6, -high * 0.42 + 3], high * 0.62, -0.25 + lean * 0.5, 0.2);
  }
  if (gleam >= 0)
    pose.body.repaint((color, x, y) =>
      (color === ICE[2] || color === ICE[3]) && Math.abs(x - y * 0.5 - gleam * 190 + 20) < 3 ? SNOW[4] : color,
    );
  return pose;
}
