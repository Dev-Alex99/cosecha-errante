import { RAMPS } from './palette.ts';
import { PETALS } from './parts.ts';

// The flower of the bar of the food: open while the beast is content.

/** Pink, as nothing else of the interface: with its stem and its leaves, nobody takes it for a cross. */
export const STALK = {
  o: PETALS.pink[1],
  x: PETALS.pink[0],
  y: RAMPS.straw[3],
  s: RAMPS.leaf[2],
  l: RAMPS.leaf[3],
};
export const FLOWER = `
.oo.oo.
oooxooo
ooyyyoo
.xyyyx.
.oo.oo.
...s.l.
.l.sll.
.llsl..
..ls...
...s...`;
export const BUD = `
...o...
.o.o.x.
.oooxx.
.oooxx.
..oxx..
...s.l.
.l.sll.
.llsl..
..ls...
...s...`;
