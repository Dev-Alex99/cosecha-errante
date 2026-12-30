import { PLAYER_COLORS } from '../art/drawings.ts';
import type { Embroidery } from './bordado.ts';
import { Pattern } from './cloth.ts';
import { picture } from './common.ts';
import { BASTARDA, JERSEY_25 } from './fonts.ts';
import * as M from './motifs.ts';

export function drawBig(at: Embroidery): Pattern {
  const { w, h } = at.big;
  const p = new Pattern(w, h);
  const low = h - 9;
  // The two plants that climb by its sides, and the ground they come from.
  for (let y = low - 27; y > -27; y -= 27)
    p.stamp(M.CLIMBER, 1, y).stamp(
      M.CLIMBER.trim()
        .split('\n')
        .map((r) => r.split('').toReversed().join(''))
        .join('\n'),
      w - 12,
      y,
    );
  p.frieze(M.TOPPING, low, 2, w - 2);
  return at.page === 'lobby' ? drawRoom(at, p) : drawMenu(at, p);
}

function drawMenu(at: Embroidery, p: Pattern): Pattern {
  const { w } = at.big;
  const short = innerHeight < 560;
  const size = short ? 26 : 39;
  const x = 16;
  // The name, in relief: the shade first.
  for (const [text, y, color, shade] of [
    ['Cosecha', short ? 24 : 36, 'r', 'd'],
    ['Errante', short ? 48 : 70, 'G', 'e'],
  ] as const) {
    p.text(text, BASTARDA, size, x + 1, y + 1, shade);
    p.text(text, BASTARDA, size, x, y, color);
  }
  if (short) return p;
  p.frieze('rrr.', 85, 16, w - 16);
  drawWalk(at, p, at.big.h - 38);
  return p;
}

/** The beast on its way, which takes a step from time to time. */
function drawWalk(at: Embroidery, p: Pattern, y: number): void {
  const { w } = at.big;
  const s = at.stepOf;
  p.stamp(M.beast(s % 2), 56, y - 6);
  p.stamp(M.SUN, w - 26, y - 4);
  for (let i = 0; i < 4; i++) {
    const x = 16 + ((((i * 36 - s * 3) % 124) + 124) % 124);
    if (x > 44 && x < 108) continue;
    if (x < w - 27) p.stamp(M.LANDS[i % 3], x, y + 14);
  }
  p.frieze('gG.gg..G.g', y + 22, 16, w - 16, s * 3);
}

function drawRoom(at: Embroidery, p: Pattern): Pattern {
  const { w } = at.big;
  const { code, roster, me } = at.room!;
  const solo = code === '';
  const short = innerHeight < 560;
  if (solo) {
    p.text('Solo', BASTARDA, short ? 26 : 39, 19, short ? 25 : 37, 'd');
    p.text('Solo', BASTARDA, short ? 26 : 39, 18, short ? 24 : 36, 'r');
  } else {
    p.text(code, JERSEY_25, 41, w / 2 + 1, short ? 32 : 43, 'd', 'center');
    p.text(code, JERSEY_25, 41, w / 2, short ? 31 : 42, 'r', 'center');
  }
  if (short) return p;
  // Who is here, and the place of who is not.
  const y = 56;
  for (let i = 0; i < (solo ? 1 : 4); i++) {
    const one = roster[i],
      x = solo ? 67 : 19 + i * 32;
    const img = picture(
      at.view.assets,
      'player.rest',
      0,
      ['legs', 'body', 'team', 'mark'],
      one ? PLAYER_COLORS[one.id] : '#fff',
    )!;
    if (one) p.image(img, x + Math.round((26 - img.width) / 2), y + 28 - img.height);
    else {
      const { data } = img.getContext('2d')!.getImageData(0, 0, img.width, img.height);
      const on = (u: number, v: number): boolean =>
        u >= 0 && v >= 0 && u < img.width && v < img.height && data[(v * img.width + u) * 4 + 3] > 140;
      for (let v = 0; v < img.height; v++)
        for (let u = 0; u < img.width; u++)
          if (on(u, v) && !(on(u - 1, v) && on(u + 1, v) && on(u, v - 1) && on(u, v + 1)) && (u + v) % 3)
            p.dot(x + 13 - (img.width >> 1) + u, y + 28 - img.height + v, '#a5613a');
    }
    if (one?.id === me) p.frieze('r', y + 30, x + 5, x + 21);
  }
  p.frieze('gG.gg..G.g', y + 28, 16, w - 16);
  drawWalk(at, p, at.big.h - 38);
  return p;
}
