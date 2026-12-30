import { BARN, BEAST } from '@ce/shared';
import { heart as heartArt } from '../entities/beast.ts';
import { clamp, ease, picture, type Told } from './common.ts';
import * as M from './motifs.ts';
import type { Sapling } from './savia.ts';
import { PALE, shadow } from './savia-page.ts';
import { THREADS } from './cloth.ts';
import {
  BARK,
  DARK_LEAF,
  FOOD,
  GOLD,
  HURT,
  INK,
  LIFE,
  LIT_LEAF,
  PINK,
  RED,
  RED_LEAF,
  Root,
  VINE,
  Word,
  blossom,
  disc,
  flower,
  glow,
  leaf,
  plate,
} from './vines.ts';

type G = CanvasRenderingContext2D;
/** The small drawings of the first style, here in plain pixels. */
export function tiny(g: G, rows: string, x: number, y: number, only?: string): void {
  rows
    .trim()
    .split(/\s+/)
    .forEach((row, dy) =>
      Array.from(row).forEach((c, dx) => {
        if (c === '.') return;
        g.fillStyle = only ?? THREADS[c] ?? '#fff';
        g.fillRect(Math.round(x) + dx, Math.round(y) + dy, 1, 1);
      }),
    );
}

/** All that is said while playing: a root for each thing that can run out. */
export function plantGame(at: Sapling, told: Told): void {
  const { garden } = at,
    { w, h } = at.size,
    { s, me, crop } = told;
  const small = h < 260;
  const long = small ? 78 : 108;
  const wait = at.born ? 0.75 : 0;
  // The heart, which is that of the beast, and its two roots.
  const hx = small ? 17 : 24,
    hy = small ? 17 : 23;
  const art = at.keep('heart', () => picture(at.view.assets, heartArt.clips.beat.clip, 0, ['body'])!);
  garden.plant('heart', {
    key: '',
    seconds: 0.5,
    wait,
    paint: () => {},
    live(g, time, t) {
      const weak = told.s.beastHp < BEAST.hp * 0.3;
      const beat = (time % (weak ? 0.8 : 1.6)) / 1.6;
      const k = ease(t) * (1 + Math.max(0, 0.12 - beat) * 1.1) * (small ? 0.6 : 0.9);
      glow(g, hx, hy, 30, weak ? '#dd3f55' : '#db6628', 0.5 * t);
      const [aw, ah] = [Math.round(art.width * k), Math.round(art.height * k)];
      g.drawImage(art, Math.round(hx - aw / 2), Math.round(hy - ah / 2), aw, ah);
    },
  });
  const life = Math.ceil((s.beastHp / BEAST.hp) * 40) / 40,
    food = Math.ceil((s.food / BEAST.foodMax) * 40) / 40;
  const y1 = small ? 11 : 15,
    y2 = small ? 23 : 31;
  const red = at.root(`red ${w}`, () => ({
    points: [
      [hx + 8, hy - 3],
      [hx + 20, y1],
      [hx + long * 0.6, y1 - 1],
      [hx + long, y1 + 1],
    ],
    wide: small ? [3, 2] : [4.6, 2.8],
    knots: 0.8,
    bark: LIFE,
  }));
  garden.plant('life', {
    key: String(life),
    seconds: 0.6,
    wait: wait + 0.15,
    paint: (g, t) => red.paint(g, t, { full: life }),
    live(g, time, t) {
      if (t === 1 && life > 0) red.sap(g, Math.min(life * red.length, (time % 1.6) * 130), 12, '#ffb465', 1.2);
    },
  });
  const low = food < 0.2;
  const gold = at.root(`gold ${w}`, () => ({
    points: [
      [hx + 7, hy + 5],
      [hx + 18, y2],
      [hx + long * 0.6, y2 + 1],
      [hx + long - 6, y2 - 1],
    ],
    wide: small ? [2.6, 1.8] : [3.8, 2.4],
    knots: 0.8,
    seed: 4,
  }));
  const fed = s.food > BEAST.wellFed;
  garden.plant('food', {
    key: `${food} ${s.content} ${fed}`,
    seconds: 0.6,
    wait: wait + 0.25,
    paint(g, t) {
      gold.bark = low ? HURT : FOOD;
      gold.paint(g, t, { full: food });
      for (const [k, on, tones] of [
        [BEAST.content / BEAST.foodMax, s.content, PINK],
        [BEAST.wellFed / BEAST.foodMax, fed, GOLD],
      ] as const) {
        const [x, y] = gold.line[Math.round(k * (gold.length - 1))];
        blossom(g, x, y, small ? 4 : 6, on ? ease(t) : 0, tones, 6);
      }
    },
  });
  plantTrip(at, told, wait, small);
  // Its own life, in leaves.
  const mine = s.players.find((p) => p.id === me);
  const leaves = Math.ceil((mine?.hp ?? 0) / 11.2);
  const base = h - (small ? 9 : 13);
  const stalk = at.root(`stalk ${w} ${h}`, () => ({
    points: [
      [4, h + 4],
      [7, base - 14],
      [14, base - (small ? 14 : 20)],
      [long, base - (small ? 13 : 19)],
    ],
    wide: [2.6, 1.3],
    bark: VINE,
    knots: 0.6,
  }));
  garden.plant('leaves', {
    key: `${leaves}`,
    seconds: 0.6,
    wait: wait + 0.3,
    paint(g, t) {
      stalk.bark = leaves < 4 ? HURT : VINE;
      stalk.paint(g, t);
      for (let i = 0; i < 9; i++) {
        const n = Math.round((0.26 + (i / 9) * 0.72) * (stalk.length - 1));
        const k = ease(t * 2 - 0.4 - i * 0.08);
        if (k <= 0 || n >= t * stalk.length) continue;
        const [x, y] = stalk.line[n];
        if (i < leaves) leaf(g, x, y, i % 2 ? 0.7 : -0.8, (small ? 8 : 11) * k, leaves < 4 ? HURT : undefined);
        else {
          g.fillStyle = INK;
          disc(g, x, y, 1.6);
        }
      }
    },
  });
  const store = s.stock.flatMap((n, i) => Array.from({ length: n }, () => i)).slice(0, BARN);
  const step = small ? 9 : 12.5;
  garden.plant('store', {
    key: `${store.join('')} ${told.tight} ${w} ${h}`,
    seconds: 0.5,
    wait: wait + 0.4,
    paint(g, t) {
      for (let i = 0; i < BARN; i++) {
        const k = ease(t * 2 - i * 0.1);
        if (k <= 0) continue;
        const x = 11 + i * step,
          y = base + (i % 2);
        g.fillStyle = told.tight ? '#dd3f55' : INK;
        disc(g, x, y, (small ? 4.6 : 6.4) * k);
        g.fillStyle = i < store.length ? '#2b6b48' : '#1c2c47';
        disc(g, x, y, (small ? 3.7 : 5.4) * k);
        if (i < store.length && k > 0.8) tiny(g, M.CROPS[store[i]], x - 3, y - 3);
      }
    },
  });
  document.querySelectorAll<HTMLElement>('.slot').forEach((el, i) => {
    const r = el.getBoundingClientRect();
    if (r.width === 0) return;
    const on = crop === i;
    const [x, y, pw, ph] = [r.left / 2, r.top / 2, r.width / 2, r.height / 2].map(Math.round);
    garden.plant(`slot${i}`, {
      key: `${x} ${y} ${pw} ${ph} ${on}`,
      seconds: 0.4,
      wait: wait + 0.35 + i * 0.1,
      paint(g, t) {
        const img = at.keep(`plate ${pw} ${ph} ${on}`, () => plate(pw, ph, on ? LIT_LEAF : DARK_LEAF, i));
        const k = ease(t);
        g.drawImage(img, x - 1, y - 1 + Math.round((1 - k) * 30), img.width, img.height);
      },
      live(g, time, t) {
        if (on && t === 1) {
          glow(g, x + pw - 6, y + 4, 16, '#efad34', 0.5 + Math.sin(time * 4) * 0.1);
          blossom(g, x + pw - 6, y + 4, small ? 6 : 8, 1, GOLD, 7);
        }
      },
    });
  });
  for (const [name, sel, tones] of [
    ['hint', '#hint', DARK_LEAF],
    ['alarm', '#alarm', RED_LEAF],
    ['drops', '#sap', DARK_LEAF],
  ] as const)
    under(at, name, sel, tones);
}

/** A leaf that is as wide as what is written over it. */
export function under(at: Sapling, name: string, sel: string, tones: readonly string[]): void {
  const el = document.querySelector<HTMLElement>(sel);
  const r = el?.getBoundingClientRect();
  if (!r || r.width < 20 || !el!.checkVisibility({ visibilityProperty: true }) || !el!.textContent) {
    at.garden.pull(name, 0.16);
    return;
  }
  const [x, y, w, h] = [r.left / 2, r.top / 2, r.width / 2, r.height / 2].map(Math.round);
  at.garden.plant(name, {
    key: `${x} ${y} ${w} ${h}`,
    seconds: 0.22,
    wait: 0,
    paint(g, t) {
      const img = at.keep(`${sel} ${w} ${h}`, () => plate(w, h, tones));
      const wide = Math.max(1, Math.round(img.width * ease(t)));
      g.drawImage(img, x - 1 + ((img.width - wide) >> 1), y - 1, wide, img.height);
    },
  });
}

function plantTrip(at: Sapling, { s, dusk, arrives }: Told, wait: number, small: boolean): void {
  const { garden } = at,
    { w } = at.size;
  const long = small ? 104 : 138;
  const y = small ? 14 : 17;
  const stem = at.root(`stem ${w}`, () => ({
    points: [
      [w + 6, y - 14],
      [w - 10, y - 4],
      [w - 22, y],
      [w - 22 - long * 0.5, y + 1],
      [w - 22 - long, y],
    ],
    wide: [3, 1.8],
    bark: VINE,
    knots: 0.9,
  }));
  // It comes from the edge, so the way goes against the stem.
  const spot = (k: number): readonly [number, number] => {
    const x = w - 22 - long + clamp(k) * (long - 8);
    return stem.line.reduce((a, b) => (Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a));
  };
  const here = Math.round(s.progress * 100) / 100,
    moon = Math.round(dusk * 50) / 50;
  garden.plant('trip', {
    key: `${here} ${moon} ${arrives} ${s.night}`,
    seconds: 0.7,
    wait: wait + 0.2,
    paint(g, t) {
      stem.paint(g, t);
      if (t < 0.9) return;
      const [bx] = spot(here);
      // What has been walked is in flower.
      for (let i = 0; i < stem.length; i += 5) {
        const [x, v] = stem.line[i];
        if (x > w - 24 || x > bx) continue;
        g.fillStyle = INK;
        disc(g, x, v, 2.1);
        g.fillStyle = i % 10 ? '#f7b8c4' : '#ffeb9c';
        disc(g, x, v, 1.1);
      }
      if (!arrives) {
        const [mx, my] = spot(moon);
        g.fillStyle = INK;
        disc(g, mx, my - 9, 5.6);
        g.fillStyle = '#48265f';
        disc(g, mx, my - 9, 4.6);
        tiny(g, M.MOON, mx - 3, my - 12, '#ffeb9c');
      }
      tiny(g, M.TURTLE, bx - 6, y - 8);
    },
    live(g, time, t) {
      const [x, v] = spot(1);
      if (arrives) glow(g, x + 6, v, 22, '#efad34', 0.6 + Math.sin(time * 3) * 0.12);
      blossom(g, x + 6, v, small ? 7 : 9.5, ease(t) * (arrives ? 1 : 0.35), RED, 7);
    },
  });
}

/** Large letters, which grow and go back. */
export function plantSay(at: Sapling, words: string, night: boolean): void {
  const { garden } = at,
    { w, h } = at.size;
  const probe = new Word(words, 0, 0, 1, {});
  const size = Math.min(h < 260 ? 1.7 : 2.9, (w * 0.62) / probe.width);
  const y = h < 260 ? 34 : 44;
  const word = new Word(words, w / 2, y, size, { bark: PALE, wide: size * 1.1, seed: words.length });
  const wide = Math.round(word.width + 90),
    high = Math.round(size * 14 + 34);
  const back = at.keep(`say ${wide} ${high}`, () =>
    shadow(wide, high, (x, v) => 1.45 - Math.hypot((x - wide / 2) / (wide / 2), (v - high / 2) / (high / 2)) * 1.45),
  );
  garden.plant(
    'say',
    {
      key: words + String(at.garden.time),
      seconds: 0.62,
      wait: 0,
      paint(g, t) {
        g.globalAlpha = clamp(t * 3);
        g.drawImage(back, Math.round((w - wide) / 2), y - 17);
        g.globalAlpha = 1;
        word.paint(g, t);
      },
      live(g, time, t) {
        word.shine(g, t, time, night ? '#a6b4ee' : '#ffb465', night ? '#fff4d0' : '#fff4d0');
      },
    },
    true,
  );
}

/** Three flowers, with what there is to choose inside. */
export function plantCards(at: Sapling, icons: ReadonlyMap<string, HTMLCanvasElement | null>): void {
  const { garden } = at,
    { w, h } = at.size;
  document.querySelectorAll<HTMLElement>('#cards button').forEach((el, i) => {
    const r = el.getBoundingClientRect();
    if (el.hidden || r.width === 0) return;
    const cx = Math.round((r.left + r.width / 2) / 2),
      top = Math.round(r.top / 2) + 30;
    const root = new Root({
      points: [
        [w / 2 + (i - 1) * 12, h + 6],
        [cx + (1 - i) * 26, top + 90],
        [cx, top + 14],
      ],
      wide: [3.6, 2.2],
      bark: BARK,
      sprouts: [{ at: 0.55, side: i ? 1 : -1, size: 12 }],
    });
    const words = el.querySelector('small')!.getBoundingClientRect();
    const name = el.querySelector('b')!;
    const [px, py, pw] = [r.left / 2, top + 26, r.width / 2].map(Math.round);
    const ph = Math.round(words.bottom / 2) - py + 9;
    const back = at.keep(`card ${pw} ${ph}`, () => plate(pw, ph, DARK_LEAF, 2));
    const icon = icons.get(name.textContent);
    garden.plant(
      `card${i}`,
      {
        key: `${name.textContent} ${cx} ${top}`,
        seconds: 0.55,
        wait: i * 0.09,
        paint(g, t) {
          root.paint(g, t * 1.6);
          const k = ease(t * 2 - 0.9);
          if (k > 0)
            g.drawImage(
              back,
              px + Math.round((pw * (1 - k)) / 2),
              py,
              Math.max(1, Math.round(back.width * k)),
              back.height,
            );
        },
        live(g, time, t) {
          const over = at.open(el);
          const open = ease(t * 1.8 - 0.8);
          if (open <= 0) return;
          glow(g, cx, top, 46, ['#dd3f55', '#efad34', '#6d74c4'][i], 0.35 + over * 0.5);
          const img = flower(27 + Math.round(over * 4), open, [RED, GOLD, PINK][i], 9, '#fff4d0');
          g.drawImage(img, cx - (img.width >> 1), top - (img.height >> 1) + Math.round(Math.sin(time * 2 + i) * 0.8));
          g.fillStyle = INK;
          disc(g, cx, top, 14 * open);
          g.fillStyle = '#2b2352';
          disc(g, cx, top, 12.6 * open);
          if (icon && open > 0.8) g.drawImage(icon, cx - (icon.width >> 1), top - (icon.height >> 1));
        },
      },
      true,
    );
  });
}
