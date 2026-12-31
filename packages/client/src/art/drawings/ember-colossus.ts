import type { EntityDrawing } from '../drawing.ts';
import { INK, SIGNS } from '../palette.ts';
import { blaze, buried, film, risen, sparks, type Halves } from '../parts.ts';
import { FEET, SIZE, colossus, type Slag } from '../slag.ts';
import { STATUE, bang, crumbles, garden } from '../slag-ending.ts';
import { ROARS, WHITE, at, bites, breaks, hammers, rests, roars, thrice, walks } from '../slag-moves.ts';
import { Sketch } from '../sketch.ts';

// The Rescoldo while it has its crust; what there is under it is in molten.ts. And how it ends, which is what everybody
// looks at before the sun comes up: a flash, its fire goes out from the feet up while it still reaches for the heart, the
// statue that is left falls apart, and the ash of a volcano is good soil.

const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);
const MOLTEN: Slag = { heat: 0.42, jaw: 0.3 };
const LAST: Slag = { heat: 0.42, open: 1, jaw: 1, lean: -1, eyes: WHITE };
const COLD: Slag = { jaw: 0.1 };
/** On its way out of the ground, that many pixels under its place. */
const rising = (under: number, how: Slag): Halves => {
  const { legs, ...rest } = colossus(how);
  return { ...risen(rest, under, FEET.y + 2, blank), legs: buried(blank().add(legs, 0, under), FEET.y + 2) };
};

export default {
  pack: 'ember',
  size: SIZE,
  feet: FEET,
  outline: INK,
  clips: {
    walk: walks(COLD),
    rest: rests(COLD),
    raise: hammers(COLD),
    gape: bites(COLD),
    climb: film(
      [
        rising(76, { ...at(0), lean: -0.5 }),
        rising(58, { ...at(1), lean: 0.4 }),
        rising(40, { ...at(2), lean: -0.4, jaw: 0.5 }),
        rising(20, { ...at(3), lean: 0.3, jaw: 0.5 }),
        colossus({ ...COLD, ...at(4), arm: 0.25, up: -3, lean: 0.3 }),
        ...[0, 1, 2, 3, 0, 1, 2, 3].map((i) =>
          colossus({ ...at(i), smoke: i / 4, arm: 1, jaw: 0.9, up: 3, lean: -0.3, vent: 0.8, eyes: WHITE }),
        ),
        colossus({ ...COLD, ...at(5) }),
      ],
      { stays: true, ticks: [16, 13, 12, 11, 7, 4, 4, 4, 4, 4, 4, 4, 4, 8] },
    ),
    // Red hot: it can only stand it.
    glow: film(
      [0, 1, 2, 3].map((i) =>
        colossus({ heat: 1, smoke: i / 4, vent: 0.45, jaw: 0.8, lean: -0.5, up: 1, eyes: WHITE }),
      ),
      { ticks: 4, loop: true },
    ),
    crack: film(
      [...breaks({ heat: 0.3 }, 16), colossus({ ...COLD, ...at(3), lean: -0.6 }), colossus({ ...COLD, ...at(4) })],
      {
        stays: true,
        ticks: [4, 6, 9, 11, 12],
      },
    ),
    shed: film([...breaks(MOLTEN, 40), ...thrice(roars(MOLTEN))], { stays: true, ticks: [4, 6, 8, ...ROARS] }),
    hurt: film(sparks(blank, FEET.x + 8, FEET.y - 48, 20), { ticks: 2, outline: false }),
    burn: film(
      blaze([SIZE.width, SIZE.height], FEET, [
        [-30, 50, 22],
        [-4, 66, 26],
        [20, 50, 20],
      ]),
      { ticks: 2.5, loop: true, outline: false },
    ),
    die: film(
      [
        bang(colossus(LAST)),
        colossus({ ...LAST, cool: 0.12 }),
        colossus({ ...LAST, lean: 0.5, open: 0.9, claw: 1, cool: 0.35 }),
        colossus({ ...LAST, lean: 0.5, open: 0.8, claw: 0.7, cool: 0.6, eyes: SIGNS.eye }),
        colossus(STATUE),
        ...[0.2, 0.36, 0.5, 0.64, 0.8].map(crumbles),
        garden(0, 1),
        garden(0.4, 0.6),
        garden(0.7, 0.4),
        garden(1, 0.2),
      ],
      { ticks: [4, 6, 8, 8, 10, 4, 3, 3, 3, 4, 9, 6, 6, 40] },
    ),
  },
} satisfies EntityDrawing;
