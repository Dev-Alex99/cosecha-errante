import { PLAYER_COLORS } from '../art/drawings.ts';
import { clamp, dice, ease, picture, sheet, type Img } from './common.ts';
import type { Growth } from './growths.ts';
import type { Sapling } from './savia.ts';
import {
  BARK,
  BLUE,
  GOLD,
  INK,
  PINK,
  RED,
  Root,
  VINE,
  WHITE,
  Word,
  blossom,
  disc,
  flower,
  glow,
  leaf,
  type Bark,
} from './vines.ts';

/** The letters: the wood without its bark, which is the lightest thing on the screen. */
export const PALE: Bark = ['#96694a', '#efd9ae', '#fff4d0', '#fff4d0'];
export const PETALS = [BLUE, GOLD, WHITE, PINK] as const;
const DARK = ['#1c2c47', '#1f3c4a', '#24484f', '#3f7070'] as const;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Shadow in steps, without a single soft edge. `how`: from 0 to 1, at each point. */
export function shadow(w: number, h: number, how: (x: number, y: number) => number): Img {
  const [c, g] = sheet(w, h);
  const img = g.createImageData(w, h);
  const px = new Uint32Array(img.data.buffer);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = Math.floor(clamp(how(x, y)) * 5 + BAYER[(y % 4) * 4 + (x % 4)] / 16);
      px[y * w + x] = ((Math.min(5, k) * 44) << 24) | 0x301219;
    }
  g.putImageData(img, 0, 0);
  return c;
}

/** Dark leaves that hang into the picture from its edges. */
function canopy(w: number, h: number): Growth {
  const list = Array.from({ length: 30 }, (_, i) => {
    const low = i % 2 === 1;
    const x = -6 + dice(i, 1) * w * 0.46,
      y = low ? h + 5 : -5;
    return { x, y, angle: (low ? -1 : 1) * (Math.PI / 2 + (dice(i, 2) - 0.5) * 1.7), long: 12 + dice(i, 3) * 16 };
  }).toSorted((a, b) => b.long - a.long);
  return {
    key: `${w} ${h}`,
    seconds: 0.8,
    wait: 0,
    paint: (g, t) => list.forEach((l, i) => leaf(g, l.x, l.y, l.angle, l.long * ease(t * 1.6 - (i / 30) * 0.6), DARK)),
  };
}

/** The big root that comes out of the heart, goes under the name, and from which all that can be chosen hangs. */
export function trunk(at: Sapling): Root {
  const { w, h } = at.size,
    heart = at.heart();
  const y = at.place('#play').y - 20;
  return new Root({
    points: [
      [heart.x - 12, heart.y + 13],
      [heart.x - 52, heart.y + 17],
      [w * 0.42, y + 14],
      [w * 0.3, y - 1],
      [w * 0.12, y + 2],
      [w * 0.04, y + 14],
      [w * 0.032, h * 0.72],
      [w * 0.038, h + 10],
    ],
    wide: [6.4, 3.6],
    knots: 1.6,
    thin: true,
    sprouts: [
      { at: 0.2, side: -1, size: 9 },
      { at: 0.24, side: 1, size: 8 },
      { at: 0.33, side: 1, size: 11 },
      { at: 0.37, side: 1, size: 6, flower: PINK },
      { at: 0.47, side: -1, size: 8 },
      { at: 0.56, side: 1, size: 10 },
      { at: 0.63, side: -1, size: 9 },
      { at: 0.68, side: 1, size: 5, flower: PINK },
      { at: 0.88, side: -1, size: 9 },
      { at: 0.93, side: 1, size: 8 },
    ],
  });
}

/** Sap from the heart, once for each beat. */
export function pulse(root: Root, time: number, wide = 1.6, speed = 230): Growth['live'] {
  return (g, now, t) => {
    if (t < 1) return;
    const every = time;
    const at = (now % every) * speed;
    root.sap(g, at, 34, '#f4683d', wide);
    root.sap(g, at, 18, '#ffeb9c', wide * 0.6);
  };
}

export function plantPage(at: Sapling, page: 'menu' | 'lobby', again: boolean): void {
  const { garden } = at,
    { w, h } = at.size;
  const quick = again ? 0 : 1;
  const shade = at.keep(`shade ${w} ${h}`, () =>
    shadow(w, h, (x, y) => 1 - (x - w * 0.27) / (w * 0.27) + Math.sin(y * 0.03 + x * 0.05) * 0.07),
  );
  garden.plant('shade', {
    key: `${w} ${h}`,
    seconds: 0.5,
    wait: 0,
    paint(g, t) {
      g.globalAlpha = t;
      g.drawImage(shade, 0, 0);
      g.globalAlpha = 1;
    },
  });
  garden.plant('canopy', canopy(w, h));
  const big = trunk(at);
  garden.plant('trunk', {
    key: `${w} ${h} ${Math.round(at.heart().x)}`,
    seconds: 1.1,
    wait: 0.1,
    paint: (g, t) => big.paint(g, t),
    live: pulse(big, 1.6),
  });
  const list = [...document.querySelectorAll<HTMLElement>(page === 'menu' ? '#play button' : '#difficulty label, #go')];
  list.forEach((el, i) => {
    const r = el.getBoundingClientRect();
    if (r.width === 0) return;
    const y = r.top / 2 + (el.id === 'go' || page === 'menu' ? r.height / 4 + 1 : 9),
      x = r.left / 2 - 13;
    const from: [number, number] = [w * 0.034 + 1, y - 16 - i * 2];
    const root = new Root({
      points: [from, [w * 0.034 + 8, y - 5], [x - 6, y - 1], [x, y]],
      wide: [2.6, 1.4],
      bark: VINE,
      sprouts: [{ at: 0.5, side: i % 2 ? 1 : -1, size: 7 }],
    });
    garden.plant(`${page}${i}`, {
      key: `${Math.round(x)} ${Math.round(y)}`,
      seconds: 0.45,
      wait: quick * 0.75 + i * 0.09,
      paint: (g, t) => root.paint(g, t),
      live(g, time, t) {
        const open = at.open(el);
        if (open > 0.05) {
          root.sap(g, ((time * 60) % (root.length + 20)) * 1, 12, '#ffeb9c', 1);
          glow(g, x, y, 20, '#f4683d', open * 0.7);
        }
        blossom(g, x, y, 9.5, ease(t) * (0.12 + open * 0.88), page === 'menu' ? PINK : RED, 7);
      },
    });
  });
}

export function plantName(at: Sapling): void {
  const { garden } = at,
    { w, h } = at.size;
  const size = h < 260 ? 1.5 : 2.5;
  const x = w * 0.068,
    y = h < 260 ? 14 : 22;
  const one = new Word('Cosecha', x, y, size, { bark: PALE, wide: size * 1.12, at: 'left', seed: 3 }),
    two = new Word('Errante', x + 12, y + 20 * size, size, { bark: PALE, wide: size * 1.12, at: 'left', seed: 8 });
  for (const [name, word, wait] of [
    ['name1', one, 0.35],
    ['name2', two, 0.6],
  ] as const)
    garden.plant(name, {
      key: `${w} ${h}`,
      seconds: 1.1,
      wait,
      paint: (g, t) => word.paint(g, t),
      live(g, time, t) {
        if (t < 1 || time % 4.8 > 1.6) return;
        word.shine(g, 1, time, '#ffb465', '#fff4d0');
      },
    });
}

export function plantRoom(at: Sapling): void {
  const { garden } = at,
    { w, h } = at.size,
    { code, roster, me } = at.room!;
  const solo = code === '';
  const size = h < 260 ? 1.7 : 2.9;
  const word = new Word(solo ? 'Solo' : code, w * 0.068, h < 260 ? 16 : 24, size, {
    bark: PALE,
    wide: size * 1.12,
    at: 'left',
    seed: 5,
  });
  garden.plant(
    'code',
    { key: code, seconds: 0.9, wait: 0.25, paint: (g, t) => word.paint(g, t) },
    garden.has('code') && at.codeShown !== code,
  );
  at.codeShown = code;
  document.querySelectorAll('#seats span').forEach((el, i) => {
    const r = el.getBoundingClientRect();
    if (r.width === 0) return;
    const one = roster[i];
    const x = Math.round((r.left + r.width / 2) / 2),
      y = Math.round(r.top / 2) - 23;
    const root = new Root({
      points: [
        [x - 14, y + 30],
        [x - 9, y + 22],
        [x - 1, y + (one ? 14 : 5)],
      ],
      wide: [2, 1.4],
      bark: VINE,
    });
    const who = one
      ? picture(at.view.assets, 'player.rest', 0, ['legs', 'body', 'team', 'mark'], PLAYER_COLORS[one.id])
      : null;
    // A bud that opens when somebody comes in.
    garden.plant(
      `seat${i}`,
      {
        key: `${one?.name ?? ''} ${x} ${y} ${one?.id === me}`,
        seconds: 0.7,
        wait: 0.7 + i * 0.12,
        paint(g, t) {
          root.paint(g, t * 2);
          const img = flower(
            one ? 22 : 20,
            one ? ease(t * 1.4 - 0.4) : 0,
            one ? PETALS[one.id] : DARK,
            8,
            one ? '#fff4d0' : '#3f7070',
          );
          g.drawImage(img, x - (img.width >> 1), y - (img.height >> 1));
          if (one) {
            g.fillStyle = INK;
            const k = ease(t * 2 - 1);
            if (k <= 0) return;
            disc(g, x, y, 15 * k);
            g.fillStyle = '#ffeb9c';
            disc(g, x, y, 14 * k);
            g.fillStyle = '#f6c85a';
            disc(g, x + 1, y + 2, 11 * k);
            if (who) g.drawImage(who, x - (who.width >> 1), y + 12 - who.height + Math.round((1 - k) * 8));
          }
        },
      },
      garden.has(`seat${i}`) && at.seats[i] !== (one?.name ?? ''),
    );
    at.seats[i] = one?.name ?? '';
  });
}
export { BARK };
