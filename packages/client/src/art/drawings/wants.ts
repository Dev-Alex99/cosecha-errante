import type { ClipDrawing, EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, type Color } from '../palette.ts';
import { Sketch } from '../sketch.ts';

// What the next level of a building still needs, over its roof: a board for each thing, one beside the other, and on it
// how many are missing or that there are enough.

const { straw: STRAW, corn: CORN, leaf: LEAF, chili: CHILI, pumpkin: PUMPKIN, linen: LINEN, basalt: BASALT } = RAMPS;
const SIZE = { width: 26, height: 15 };
const COLORS: Readonly<Record<string, Color>> = {
  w: LINEN[4],
  y: CORN[3],
  Y: CORN[4],
  a: CORN[2],
  A: CORN[1],
  l: LEAF[3],
  g: LEAF[2],
  r: CHILI[2],
  R: CHILI[3],
  d: CHILI[1],
  o: PUMPKIN[2],
  O: PUMPKIN[3],
  P: PUMPKIN[4],
  e: PUMPKIN[1],
  s: STRAW[3],
  S: STRAW[4],
  t: STRAW[2],
  T: STRAW[1],
};

/** The board, with a picture on its left and room for the figure on its right. */
const board = (picture: string): ClipDrawing => ({
  ticks: 1,
  outline: false,
  body: new Sketch(SIZE.width, SIZE.height)
    .rect(1, 0, 24, 15, INK)
    .rect(0, 1, 26, 13, INK)
    .rect(1, 1, 24, 13, BASALT[2])
    .rect(1, 2, 24, 12, BASALT[1])
    .stamp(picture, COLORS, 3, 3),
});

const FIGURES = [
  '.www. ww.ww ww.ww ww.ww ww.ww ww.ww .www.',
  '..ww. .www. ..ww. ..ww. ..ww. ..ww. .wwww',
  '.www. ww.ww ...ww ..ww. .ww.. ww... wwwww',
  'wwww. ...ww ...ww .www. ...ww ...ww wwww.',
  '...ww ..www .w.ww ww.ww wwwww ...ww ...ww',
  'wwwww ww... wwww. ...ww ...ww ww.ww .www.',
  '.www. ww... ww... wwww. ww.ww ww.ww .www.',
  'wwwww ...ww ...ww ..ww. ..ww. .ww.. .ww..',
  '.www. ww.ww ww.ww .www. ww.ww ww.ww .www.',
  '.www. ww.ww ww.ww .wwww ...ww ...ww .www.',
  // There are enough.
  '......ll .....ll. ll..ll.. lllll... .lll.... ..l.....',
];

const drawing: EntityDrawing = {
  pack: 'village',
  size: SIZE,
  feet: { x: 13, y: 15 },
  clips: {
    corn: board('.....yY.. ....yYay. ...yYaya. ...yayaA. .l.ayayA. .ll.yaA.l ..llgAgl. ...lggl.. ....gg...'),
    chili: board('.......l. .....lg.. ....ggg.. ...rRrd.. ..rRrrd.. ..rRrd... ..rrrd... ...rd.... ....d....'),
    pumpkin: board('.....g... ....gl... ..oOooOo. .oOPooOoe .oOPooOoe .oOOooOoe .ooOooooe ..eoooee.'),
    // Amber, with something asleep in it.
    relic: board('....S.... ...SSs... ..SSsst.. ..SsTst.. .SsTTstt. .SssTstT. ..sssttT. ...ttTT..'),
    // Each frame is a figure, and the last one is that there are enough.
    count: {
      ticks: 1,
      outline: false,
      body: FIGURES.map((figure, i) => new Sketch(SIZE.width, SIZE.height).stamp(figure, COLORS, i > 9 ? 15 : 16, 4)),
    },
  },
};
export default drawing;
