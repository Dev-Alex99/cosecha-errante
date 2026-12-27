import type { EntityDrawing } from '../drawing.ts';

// PROVISIONAL, like the tick: enough to see that it is hard, that something waits inside, and when it is open. It does
// not follow any of the styles the owner is choosing from.

const WIDTH = 28;
const HEIGHT = 22;
const EMPTY = '.'.repeat(WIDTH);

/** Rows centred on the frame, with the last one on the ground and `up` more below it. */
function mound(rows: string, up = 0): string {
  const drawn = rows.trim().split(/\s+/);
  const above = HEIGHT - 3 - up - drawn.length;
  return [
    ...Array.from({ length: above }, () => EMPTY),
    ...drawn.map((row) => row.padStart((WIDTH + row.length) >> 1, '.').padEnd(WIDTH, '.')),
    ...Array.from({ length: 3 + up }, () => EMPTY),
  ].join('\n');
}

const SHUT = mound(`
  .........mm.........
  ........mmnn........
  .......NNNNNN.......
  ......mmnnnnnn......
  .....mmnnnnnnnn.....
  .....NNNNNNNNNN.....
  ....mmnnnnnnnnnn....
  ...mmnnnhhhhnnnnN...
  ...mnnnhhhhhhnnnN...
  ...NNNhhhhhhhhNNN...
  ..mmnnhhhhhhhhnnnN..
  ..mnnnhhhhhhhhnnnN..
  ..mnnnnhhhhhhnnnnN..
  ..NNNNNNhhhhNNNNNN..
  ...mnnnnnnnnnnnnN...
  ....NNNNNNNNNNNN....`);
/** A little fatter: it breathes. */
const FULL = mound(`
  .........mm.........
  ........mmnn........
  .......NNNNNN.......
  .....mmmnnnnnnn.....
  ....mmnnnnnnnnnn....
  ....NNNNNNNNNNNN....
  ...mmnnnnnnnnnnnn...
  ..mmnnnnhhhhnnnnnN..
  ..mnnnnhhhhhhnnnnN..
  ..NNNNhhhhhhhhNNNN..
  .mmnnnhhhhhhhhnnnnN.
  .mnnnnhhhhhhhhnnnnN.
  .mnnnnnhhhhhhnnnnnN.
  ..NNNNNNhhhhNNNNNN..
  ...mnnnnnnnnnnnnN...
  ....NNNNNNNNNNNN....`);
const OPEN = mound(`
  ..........m.........
  ...m.....mn.........
  ..mmn....NN....nn...
  ..mnnN.hhhhhh.NnnN..
  ..NNNNhhhhhhhhNNNN..
  .mmnnhhhphhhhhhnnnN.
  .mnnnhhhhhhphhhnnnN.
  .mnnnnhhphhhhhnnnnN.
  ..NNNNNhhhhhhNNNNN..
  ...mnnnnnnnnnnnnN...
  ....NNNNNNNNNNNN....`);

/** What looks out of the hole. */
const eyes = (...at: [x: number, y: number][]): string =>
  Array.from({ length: HEIGHT }, (_, y) =>
    Array.from(EMPTY, (dot, x) => (at.some((eye) => eye[0] === x && eye[1] === y) ? 'y' : dot)).join(''),
  ).join('\n');
const PAIR: [number, number][] = [
  [11, 13],
  [13, 13],
];
const OTHER: [number, number][] = [
  [14, 11],
  [16, 11],
];

const SHADOW =
  mound(`
  .......ssssssssss.......
  ..ssssssssssssssssssss..
  .ssssssssssssssssssssss.
  ...ssssssssssssssssss...
  ......ssssssssssss......`).replace(new RegExp(`^${EMPTY}\n${EMPTY}\n`), '') + `\n${EMPTY}\n${EMPTY}`;

export default {
  provisional: true,
  size: { width: WIDTH, height: HEIGHT },
  feet: { x: 14, y: 18 },
  palette: {
    m: '#d8cfe0',
    n: '#978fa3',
    N: '#5b5269',
    h: '#1c1020',
    p: '#8a559f',
    y: '#ffd85c',
    w: '#fff4dc',
    s: '#150f1f59',
  },
  outline: '#2a1b2d',
  clips: {
    shut: {
      ticks: [16, 5, 14, 3],
      loop: true,
      ground: SHADOW,
      body: [SHUT, FULL, SHUT, FULL],
      glow: [eyes(...PAIR), eyes(...PAIR, ...OTHER), eyes(...OTHER), eyes(...PAIR, ...OTHER)],
    },
    open: {
      ticks: 4,
      loop: true,
      ground: SHADOW,
      body: OPEN,
      glow: [eyes([12, 13]), eyes([12, 13], [15, 14]), eyes([15, 14])],
    },
    /** It bursts: the pieces fly off over the hole that `open` already shows. */
    burst: {
      ticks: [2, 3, 3, 4],
      body: [
        SHUT.replace(/[mnNh]/g, 'w'),
        mound(
          `
          ....mn......nn......nN..
          ....nN......nNn.....NN..
          ........................
          ..mn......mnn......nn...
          ..nNN......N.......nNN..
          ........................
          .nn...................nN
          .NN...................NN`,
          6,
        ),
        mound(
          `
          ..n..........n........N.
          ........................
          ........................
          nn....................nN
          N......................N
          ........................
          ........................
          n......................N`,
          8,
        ),
        mound(
          `
          n......................N
          ........................
          ........................
          ........................
          n......................N`,
          3,
        ),
      ],
    },
  },
} satisfies EntityDrawing;
