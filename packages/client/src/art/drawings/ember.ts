import type { EntityDrawing } from '../drawing.ts';
import { RAMPS } from '../palette.ts';
import { cycle, film, flame, wave, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// What burns slowly: a low flame that goes all along the foot of whoever burns, and coals that beat stuck to their body. In
// amber, and never in the red of a blow. Its smoke and what jumps to somebody else are of the game (entities/ember.ts).

const { lava: COAL, ash: ASH } = RAMPS;
/** From the edge to the middle, as those of `RAMPS.fire`. */
const AMBER = [COAL[2], COAL[3], COAL[3], COAL[4]];
const SIDE = 60,
  X = 30,
  Y = 48;

type Spots = readonly (readonly [x: number, up: number, size: number])[];
interface Fire {
  /** From the back to the front: how far from the middle, how high its foot is and how tall it is. */
  flames: Spots;
  coals: Spots;
}
const SMALL: Fire = {
  flames: [
    [-9, 3, 11],
    [9, 3, 11],
    [-5, 1, 9],
    [5, 1, 9],
    [0, 0, 7],
  ],
  coals: [
    [-4, 9, 1.9],
    [5, 7, 1.7],
    [1, 12, 1.5],
  ],
};
const BIG: Fire = {
  flames: [
    [-17, 5, 17],
    [17, 5, 17],
    [-11, 2, 13],
    [11, 2, 13],
    [-5, 0, 10],
    [5, 0, 11],
  ],
  coals: [
    [-10, 14, 2.6],
    [9, 11, 2.8],
    [-3, 19, 2.2],
    [6, 23, 1.9],
    [-1, 9, 2],
  ],
};

/** `left`: 1 while it burns, and less and less until nothing is left of the flame. The coals are the last to go out. */
function burning({ flames, coals }: Fire, turn: number, left = 1): Pose {
  const glow = new Sketch(SIDE, SIDE);
  coals.forEach(([x, up, size], i) => {
    const beat = wave(turn + i * 0.29);
    const ramp = left < 0.35 ? COAL.slice(0, 2) : beat > 0 ? COAL.slice(2, 5) : COAL.slice(1, 4);
    glow.ball(X + x, Y - up, size, size * 0.8, ramp);
  });
  flames.forEach(([x, up, tall], i) => {
    const high = tall * left * (1 + 0.16 * wave(turn + i * 0.37));
    if (high > 2.5) flame(glow, X + x, Y - up, high, turn + i * 0.31, AMBER);
  });
  return { glow };
}
/** What it does over and over, and how it goes out in two seconds: SLOW_FIRE.fades. */
const lasting = (fire: Fire) =>
  film(
    cycle(6, (turn) => burning(fire, turn)),
    { ticks: 3, loop: true },
  );
const FADES = 12;
const fading = (fire: Fire) =>
  film(
    Array.from({ length: FADES }, (_, i) => burning(fire, i / 6, 0.8 - (0.7 * i) / (FADES - 1))),
    { ticks: 5 },
  );

/** One bit of smoke, which the game lets go up: round, and lit from above. */
const smoke = (r: number): Pose[] => [{ glow: new Sketch(SIDE, SIDE).ball(X, Y, r, r * 0.8, ASH.slice(1, 4)) }];
/** What jumps from one to another: a flame with its heart white, so that it is told from those that stay below. */
const tongue = (tall: number): Pose[] =>
  [0.25, -0.25].map((sway) => ({
    glow: flame(new Sketch(SIDE, SIDE), X, Y, tall, sway, AMBER).ball(X, Y - tall * 0.3, tall * 0.24, tall * 0.2, [
      RAMPS.fire.at(-1)!,
    ]),
  }));

export default {
  pack: 'crafts',
  size: { width: SIDE, height: SIDE },
  feet: { x: X, y: Y },
  clips: {
    small: lasting(SMALL),
    smallFades: fading(SMALL),
    big: lasting(BIG),
    bigFades: fading(BIG),
    puff: film(smoke(3), { ticks: 3 }),
    wisp: film(smoke(2), { ticks: 3 }),
    tongue: film(tongue(17), { ticks: 2 }),
    lick: film(tongue(11), { ticks: 2 }),
  },
} satisfies EntityDrawing;
