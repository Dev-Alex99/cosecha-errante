import { Rectangle, Texture } from 'pixi.js';
import { ARENA_RX, ARENA_RY } from '@ce/shared';
import type { SpriteName } from './looks.ts';

/**
 * Todo el arte se genera al arrancar: cero descargas y un único atlas,
 * así la GPU dibuja casi todas las entidades en un solo lote.
 */
const PAL: Record<string, string> = {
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
export const PLAYER_COLORS = ['#4f8fe0', '#e0605a', '#8ac44b', '#c678dd'] as const;
const PLAYER_SHADES = ['#2f5aa6', '#a63a45', '#56893a', '#8446a0'];

interface Art {
  rows: string[];
  mirror?: boolean;
  outline?: boolean;
}

const ART = {
  player: {
    mirror: true,
    rows: [
      '....hhh',
      '...hhhh',
      '...HHHH',
      '.hhhhhh',
      'hhhhhhh',
      '.HHSSSS',
      '..sssss',
      '..sseSs',
      '..sssss',
      '...Ssss',
      '..ccccc',
      '.cccCcc',
      '.sccccc',
      '..CCCCC',
      '...bb..',
      '...bb..',
    ],
  },
  tick: {
    mirror: true,
    rows: [
      '.....PP.',
      '...PPppp',
      'p.Pppplp',
      '.pPpplpp',
      '..Pppppp',
      'ppPppppp',
      '..Ppywpp',
      '.pPpyepp',
      'p..Ppppr',
      '....PPRR',
    ],
  },
  wasp: {
    mirror: true,
    rows: [
      '.tt.....',
      'twwt.kk.',
      'twwwt..k',
      '.twwtyyy',
      '..twyyyy',
      '....yrwy',
      '....yeyy',
      '....kkkk',
      '....yyyy',
      '....kkkk',
      '.....yyy',
      '......kk',
      '.......k',
    ],
  },
  locust: {
    mirror: true,
    rows: [
      'g.....g.',
      '.g...g..',
      '..g.gggg',
      '...ggwgg',
      'G..ggegg',
      '.G.Ggggg',
      '..GGGggg',
      '.G.GgGgG',
      'G..GggGg',
      '..G.GggG',
      '.G...GGG',
    ],
  },
  corn: {
    mirror: true,
    rows: [
      '......yy',
      '.....yyY',
      '....yyYy',
      '....yYyy',
      'G...yyyY',
      'gG..rwyy',
      'ggG.wryY',
      '.ggGyyyy',
      '.gggYkkk',
      '..ggykww',
      '..GggYkk',
      '...Gggyy',
      '...GGggg',
      '..kk.GGG',
    ],
  },
  chili: {
    mirror: true,
    rows: [
      '......gG',
      '....GggG',
      '...Grrgg',
      '..rrrrrr',
      '..rkrrrr',
      '..rwkrrr',
      '..rwwrrr',
      '..Rrrrrr',
      '..Rrrkkk',
      '...Rrkww',
      '...RRrkk',
      '....RRrr',
      '...kkRRR',
    ],
  },
  pumpkin: {
    mirror: true,
    rows: [
      '.........nN',
      '........gnn',
      '....OOooggn',
      '..OooooOooo',
      '.OoooooOooo',
      '.OokooooOoo',
      'OookkooooOo',
      'OoowwkoooOo',
      'OooowwkooOo',
      'OoooooooooO',
      'OookoooooOo',
      'OookkkkkkkO',
      '.OokwkwkwkO',
      '.OookkkkkkO',
      '..OoooooOoo',
      '...OOooOOoo',
      '....kk.OOOO',
    ],
  },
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
  ripe0: {
    rows: [
      '....y....',
      '...yyY...',
      '.g.yYy.g.',
      'gG.yyY.Gg',
      'gg.yYy.gg',
      '.ggyyYgg.',
      '..ggYgg..',
      '...gGg...',
      '...GGG...',
      '....G....',
    ],
  },
  ripe1: {
    rows: [
      '...ggg...',
      '.gggGggg.',
      'gGgggggGg',
      'rgGgGgrgr',
      'rr.gGrr.r',
      '.r.Rr.r.R',
      '...Rr.R..',
      '....G....',
      '...GGG...',
    ],
  },
  ripe2: {
    rows: [
      '.....nN......',
      '..OOogGoOO...',
      '.OooOooOooOgg',
      'OooOooooOooOg',
      'OwoOooooOooO.',
      'OooOooooOooO.',
      'OooOooooOooO.',
      '.OooOooOooO..',
      '..OOOOOOOO...',
    ],
  },
  pebble: { rows: ['.xx.', 'xwxX', 'xxXX', '.XX.'] },
  kernel: { rows: ['.yy.', 'ywyY', '.YY.'] },
  bomb: { rows: ['...nN...', '..OgoO..', '.OoOooO.', 'OwoOooOO', 'OooOooOO', '.OoOooO.', '..OOOO..'] },
  spit: { rows: ['.gg.', 'gwgG', 'ggGG', '.GG.'] },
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
} satisfies Record<string, Art>;

const DIGITS = [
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

type Img = HTMLCanvasElement;
/** The sprites written by hand above. SpriteName adds those that code makes from them. */
export type DrawnSprite = keyof typeof ART;

function canvas(w: number, h: number): [Img, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function paint(a: Art, swap: Record<string, string> = {}): Img {
  const rows = a.mirror ? a.rows.map((r) => r + Array.from(r).reverse().join('')) : a.rows;
  const w = Math.max(...rows.map((r) => r.length)),
    h = rows.length;
  const [c, g] = canvas(w + 2, h + 2);
  const solid = (x: number, y: number): boolean => rows[y]?.[x] !== undefined && rows[y][x] !== '.';
  for (let y = -1; y <= h; y++)
    for (let x = -1; x <= w; x++) {
      if (solid(x, y)) g.fillStyle = swap[rows[y][x]] ?? PAL[rows[y][x]];
      else if (a.outline !== false && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)))
        g.fillStyle = PAL.k;
      else continue;
      g.fillRect(x + 1, y + 1, 1, 1);
    }
  return c;
}

function radial(size: number, stops: [number, string][]): Img {
  const [c, g] = canvas(size, size);
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, col] of stops) grad.addColorStop(o, col);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

const hex = (h: string): [number, number, number] => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
];

/** Ruido de valor barato y repetible; `wrap` permite mosaicos sin costura. */
function noise(x: number, y: number, cell: number, wrap = 0): number {
  const fx = x / cell,
    fy = y / cell,
    x0 = Math.floor(fx),
    y0 = Math.floor(fy);
  const m = wrap ? wrap / cell : 0;
  const r = (i: number, j: number): number => {
    if (m) {
      i = ((i % m) + m) % m;
      j = ((j % m) + m) % m;
    }
    let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + cell * 1274126177;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const s = (t: number): number => t * t * (3 - 2 * t);
  const u = s(fx - x0),
    v = s(fy - y0);
  const a = r(x0, y0) * (1 - u) + r(x0 + 1, y0) * u,
    b = r(x0, y0 + 1) * (1 - u) + r(x0 + 1, y0 + 1) * u;
  return a * (1 - v) + b * v;
}

function raster(w: number, h: number, shade: (x: number, y: number) => [number, number, number] | null): Img {
  const [c, g] = canvas(w, h);
  const img = g.createImageData(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const col = shade(x, y);
      if (!col) continue;
      const i = (y * w + x) * 4;
      img.data[i] = col[0];
      img.data[i + 1] = col[1];
      img.data[i + 2] = col[2];
      img.data[i + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  return c;
}

const RIM = 26,
  LIP = 24;
export const SHELL_W = (ARENA_RX + RIM) * 2;
export const SHELL_H = (ARENA_RY + RIM) * 2 + LIP;

/** Caparazón: prado arriba, anillo de placas alrededor y canto visible abajo. */
function shell(): Img {
  const rx = ARENA_RX + RIM,
    ry = ARENA_RY + RIM;
  const grass = ['#4c8a45', '#5a9c4b', '#69ad51', '#7dbd59'].map(hex);
  const plate = ['#6d5a4d', '#83705c', '#9b886d', '#b5a27f'].map(hex);
  const dark = hex('#3a2c33'),
    side = ['#4a3a3b', '#5a4844'].map(hex);
  return raster(SHELL_W, SHELL_H, (px, py) => {
    const x = px - rx,
      y = py - ry;
    const outer = Math.hypot(x / rx, y / ry);
    if (outer > 1) {
      if (y < 0 || Math.hypot(x / rx, (y - LIP) / ry) > 1) return null;
      const seg = Math.floor(Math.atan2(y, x) * 14);
      return Math.hypot(x / rx, (y - LIP + 2) / ry) > 1 ? dark : side[seg & 1];
    }
    const inner = Math.hypot(x / (ARENA_RX + 5), y / (ARENA_RY + 5));
    if (inner > 1) {
      const a = (Math.atan2(y / ry, x / rx) / (Math.PI * 2)) * 34,
        f = a - Math.floor(a);
      if (f < 0.05 || outer > 0.993 || inner < 1.008) return dark;
      const light = 1.7 - f * 1.4 - (y / ry) * 0.7 + noise(px, py, 5) * 0.9;
      return plate[Math.max(0, Math.min(3, Math.floor(light + 0.4)))];
    }
    const n = noise(px, py, 48) * 1.7 + noise(px, py, 12) * 0.9 + noise(px, py, 2) * 0.7 - (inner > 0.955 ? 1.3 : 0);
    // Senderos de tierra entre el corazón, los bancales y la boca.
    const path = Math.min(
      Math.abs(y) + (x < -20 ? 40 : 0),
      Math.abs(Math.abs(y) - 74) + (Math.abs(x) < 72 ? 0 : 40),
      Math.abs(x) + (Math.abs(y) < 80 ? 0 : 40),
    );
    if (path + noise(px, py, 8) * 7 < 10) return noise(px, py, 3) > 0.62 ? hex('#a9835a') : hex('#b8925f');
    return grass[Math.max(0, Math.min(3, Math.floor(n)))];
  });
}

/** Piel de la bestia: elipse con volumen, manchas y contorno. */
function hide(w: number, h: number, extra?: (x: number, y: number) => [number, number, number] | null): Img {
  const skin = ['#3f5a58', '#507069', '#66877a', '#82a08a'].map(hex),
    dark = hex('#24303a');
  return raster(w, h, (px, py) => {
    const x = (px - w / 2 + 0.5) / (w / 2),
      y = (py - h / 2 + 0.5) / (h / 2),
      d = Math.hypot(x, y);
    if (d > 1) return null;
    const e = extra?.(px, py);
    if (e) return e;
    if (d > 1 - 5 / Math.min(w, h)) return dark;
    const l = 2.1 - y * 1.5 - d * 0.7 + (noise(px, py, 9) - 0.5) * 1.5;
    return skin[Math.max(0, Math.min(3, Math.floor(l)))];
  });
}

function head(): Img {
  const w = 104,
    h = 84;
  const eye =
    (cy: number) =>
    (x: number, y: number): [number, number, number] | null => {
      const d = Math.hypot((x - 66) / 9, (y - cy) / 7);
      if (d > 1) return null;
      if (d > 0.8) return hex('#24303a');
      if (Math.hypot(x - 69, y - cy) < 3.4) return hex('#2a1b2d');
      return Math.hypot(x - 63, y - cy + 3) < 1.6 ? hex('#ffffff') : hex('#ffcf56');
    };
  const a = eye(20),
    b = eye(64);
  return hide(
    w,
    h,
    (x, y) =>
      a(x, y) ??
      b(x, y) ??
      (x > 90 && Math.abs(Math.abs(y - 42) - 8) < 2 ? hex('#24303a') : null) ??
      (x > 26 && x < 30 && Math.abs(y - 42) < 26 && noise(x, y, 4) > 0.3 ? hex('#3f5a58') : null),
  );
}

function ground(): Img {
  const S = 256,
    c = ['#54684a', '#5f7550', '#6b8357', '#7b9160'].map(hex),
    sand = hex('#94895f');
  return raster(S, S, (x, y) => {
    const n = noise(x, y, 64, S) * 2.2 + noise(x, y, 16, S) * 1.4 + noise(x, y, 4, S) * 0.5;
    if (noise(x + 90, y, 64, S) * 0.75 + noise(x, y, 8, S) * 0.25 > 0.72) return sand;
    return c[Math.max(0, Math.min(3, Math.floor(n)))];
  });
}

export interface Assets {
  sprite(name: SpriteName): Texture;
  image(name: SpriteName): HTMLCanvasElement;
  shell: Texture;
  head: Texture;
  leg: Texture;
  ground: Texture;
}

function texture(c: Img): Texture {
  const t = Texture.from(c);
  t.source.scaleMode = 'nearest';
  return t;
}

export function buildAssets(): Assets {
  const images = new Map<string, Img>();
  for (const [name, art] of Object.entries<Art>(ART)) if (name !== 'player') images.set(name, paint(art));
  PLAYER_COLORS.forEach((c, i) => images.set(`player${i}`, paint(ART.player, { c, C: PLAYER_SHADES[i] })));
  DIGITS.forEach((d, i) =>
    images.set(
      `d${i}`,
      paint({
        rows: [0, 3, 6, 9, 12].map((o) =>
          d
            .slice(o, o + 3)
            .replaceAll('0', '.')
            .replaceAll('1', 'w'),
        ),
      }),
    ),
  );
  images.set('soilWet', paint(ART.soilDry, { d: '#553428', D: '#3c2420', n: '#6b4433' }));

  const [px, pg] = canvas(4, 4);
  pg.fillStyle = '#fff';
  pg.fillRect(0, 0, 4, 4);
  images.set('px', px);
  images.set(
    'glow',
    radial(128, [
      [0, 'rgba(255,255,255,.9)'],
      [0.35, 'rgba(255,255,255,.35)'],
      [1, 'rgba(255,255,255,0)'],
    ]),
  );
  const [sh, sg] = canvas(20, 9);
  sg.fillStyle = '#150f1f';
  sg.beginPath();
  sg.ellipse(10, 4.5, 9.5, 4, 0, 0, 7);
  sg.fill();
  images.set('shadow', sh);
  const [ring, rg] = canvas(100, 100);
  rg.strokeStyle = '#fff';
  rg.lineWidth = 3;
  rg.beginPath();
  rg.arc(50, 50, 48, 0, 7);
  rg.stroke();
  images.set('ring', ring);

  // Empaquetado por estantes en un atlas de 512x512.
  const [atlas, g] = canvas(512, 512);
  const frames = new Map<string, Rectangle>();
  let x = 1,
    y = 1,
    row = 0;
  for (const [name, img] of [...images].sort((a, b) => b[1].height - a[1].height)) {
    if (x + img.width + 1 > 512) {
      x = 1;
      y += row + 1;
      row = 0;
    }
    if (y + img.height > 512) throw new Error('El atlas se quedó pequeño');
    g.drawImage(img, x, y);
    frames.set(name, new Rectangle(x, y, img.width, img.height));
    x += img.width + 1;
    row = Math.max(row, img.height);
  }
  const { source } = texture(atlas);
  const textures = new Map([...frames].map(([n, frame]) => [n, new Texture({ source, frame })]));

  return {
    sprite: (n) => {
      const t = textures.get(n);
      if (!t) throw new Error(`Falta el sprite ${n}`);
      return t;
    },
    image: (n) => images.get(n)!,
    shell: texture(shell()),
    head: texture(head()),
    leg: texture(hide(92, 74)),
    ground: texture(ground()),
  };
}
