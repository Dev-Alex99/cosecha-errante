// Every sprite drawn by hand, one letter for each pixel.

export const PAL: Record<string, string> = {
  k: '#2a1b2d',
  s: '#f2bd92',
  S: '#cf8a63',
  h: '#ecc860',
  H: '#b98434',
  w: '#fff4dc',
  e: '#2a1b2d',
  r: '#e5483f',
  R: '#9f2a37',
  g: '#74b84c',
  G: '#3f7d41',
  y: '#ffd85c',
  Y: '#d8982b',
  o: '#f28c38',
  O: '#b8522a',
  p: '#8a559f',
  P: '#553070',
  l: '#c892d8',
  n: '#96643f',
  N: '#603c2c',
  t: '#6fc7d1',
  T: '#36758c',
  b: '#4d3340',
  c: '#ff00ff',
  C: '#aa00aa',
  x: '#b7b3c4',
  X: '#767089',
  d: '#7b4e33',
  D: '#5a3626',
};
/** They are told apart with any colour blindness: docs/ARTE.md. */
export const PLAYER_COLORS = ['#86c8ff', '#f6c85a', '#ffffff', '#2f4fa8'] as const;

export interface Drawing {
  rows: string[];
  mirror?: boolean;
  outline?: boolean;
}

export const DRAWINGS = {
  heart: {
    mirror: true,
    rows: [
      '.....XX....',
      '...rrrXX...',
      '..rrrrrrX..',
      '.rrwrrrrrXX',
      '.rwwrrrrrrX',
      '.rwrrrrrrrr',
      '.rrrrrrrrrr',
      '.Rrrrrrrrrr',
      '..Rrrrrrrrr',
      '..RRrrrrrrr',
      '...RRrrrrrr',
      '....RRrrrrr',
      '.....RRrrrr',
      '.....XRRrrr',
      '....XX.RRrr',
      '...XX...RRr',
      '..XX..X..RR',
      '......XX...',
    ],
  },
  soilDry: {
    outline: false,
    rows: [
      '.DDDDDDDDDDDDDDDD.',
      'DddddddddddddddddD',
      'DdDDDDDDDDDDDDDDdD',
      'DddddddddddddddddD',
      'DddddnddddddnddddD',
      'DdDDDDDDDDDDDDDDdD',
      'DddddddddddddddddD',
      'DdddddddnddddddddD',
      'DdDDDDDDDDDDDDDDdD',
      'DddnddddddddddnddD',
      'DddddddddddddddddD',
      'DdDDDDDDDDDDDDDDdD',
      'DddddddddddddddddD',
      '.DDDDDDDDDDDDDDDD.',
    ],
  },
  sprout0: { rows: ['.g...g.', 'ggg.ggg', '..gGg..', '...G...', '...G...'] },
  sprout1: {
    rows: ['..g...g..', '.ggg.ggg.', 'gG.gGg.Gg', '...gGg...', 'gg..G..gg', '.Ggggg.G.', '...GGG...', '....G....'],
  },
  tree: {
    mirror: true,
    outline: false,
    rows: [
      '.....GGG',
      '...GGggg',
      '..GggggG',
      '.GgggGgg',
      '.GggGggg',
      'GGgggggG',
      'GGgGgggg',
      '.GGggGgg',
      '..GGGGGG',
      '......NN',
      '......Nn',
    ],
  },
  rock: { outline: false, rows: ['...xxxx...', '..xwxxxX..', '.xxxxxXXX.', 'xxxxXxxXXX', 'XXXXXXXXXX'] },
  arrow: { outline: false, rows: ['w....', 'www..', 'wwwww', 'www..', 'w....'] },
} satisfies Record<string, Drawing>;

export const DIGITS = [
  '111101101101111',
  '010110010010111',
  '111001111100111',
  '111001011001111',
  '101101111001001',
  '111100111001111',
  '111100111101111',
  '111001010010010',
  '111101111101111',
  '111101111001111',
];
