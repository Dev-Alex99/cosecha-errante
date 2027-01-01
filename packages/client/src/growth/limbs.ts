import { BARN, STRETCHES } from '@ce/shared';
import { CROP_CARDS } from '../entities/index.ts';
import { INK, RAMPS } from '../art/palette.ts';
import { Growth, lineThrough, type Point, type Tones } from './brush.ts';
import { Living, isCalm, pixelsOf, still } from './living.ts';
import {
  CREAM,
  DRY,
  GOLD,
  HURT,
  PINK,
  RED,
  TEAM,
  VINE,
  bead,
  bow,
  flowerOf,
  hat,
  lightOf,
  moon,
  walker,
} from './pieces.ts';

// Each thing that the interface tells, as something that grows. Nothing here moves by itself in the frames of the game:
// they are painted when what they say changes, and style.css moves them.

/** How long a root is, all of which tells, and where it stops falling from the heart. In its pixels. */
const ROOT = { long: 88, falls: 14, high: 16 } as const;
/** How long what has been lost is seen, in ms. */
const LOST_LASTS = 750;
const ROOT_WIDTH = ROOT.long + 2;

/** A root with something that can run out: its sap gets as far as there is of it, and from there on it is dry and thin. */
export class RootBar {
  private readonly full: HTMLElement;
  private readonly lost: HTMLElement;
  /** From where on there is nothing, from its end and in %. */
  private dry = 0;

  /** `start`: how high it comes out of the heart. */
  constructor(
    box: HTMLElement,
    full: HTMLElement,
    { tones, start, light }: { tones: Tones; start: number; light: string },
  ) {
    const line = lineThrough([
      [0, start],
      [ROOT.falls - 2, 8],
      [(ROOT.falls + ROOT.long) / 2, 7],
      [ROOT.long, 9],
    ]).map(([x, y], i): Point => [x, y + Math.sin(i * 0.11 + start) * 0.8]);
    const root = (width: readonly [number, number], colors: Tones): Growth =>
      new Growth(ROOT_WIDTH, ROOT.high).root({ line, wide: width, tones: colors });
    this.full = full;
    this.lost = document.createElement('u');
    this.lost.append(still(root([4.4, 2.8], lightOf(CREAM))));
    const sap = document.createElement('s'),
      lit = new Growth(ROOT_WIDTH, ROOT.high);
    for (const [x, y] of line) lit.disc(x, y - 1, 1, light);
    sap.append(still(lit));
    full.append(still(root([4.4, 2.8], tones)), sap);
    box.prepend(still(root([2.6, 1.2], DRY)), this.lost);
  }

  /** From 0 to 1. */
  set(ratio: number): void {
    const before = this.dry;
    this.dry = (((1 - ratio) * ROOT.long + 2) / ROOT_WIDTH) * 100;
    this.full.style.clipPath = `inset(0 ${this.dry}% 0 0)`;
    if (before === 0 || before >= this.dry || isCalm()) return;
    // What it has just lost stays lit for a moment.
    this.lost.style.clipPath = `inset(0 ${before}% 0 ${100 - this.dry}%)`;
    this.lost.animate([{ opacity: 1 }, { opacity: 1, offset: 0.4 }, { opacity: 0 }], LOST_LASTS);
  }
}

/** A bud, and over it the flower that it turns into. */
export class Blossom {
  private readonly flower: Living;

  /** `bud`: its size, or 0 if there is nothing until it opens. */
  constructor(on: HTMLElement, bud: number, radius: number, tones: Tones, petals: number) {
    this.flower = new Living(flowerOf(radius, tones, petals));
    this.flower.el.classList.add('flower');
    if (bud > 0) on.append(still(flowerOf(bud, tones, 4, tones[1])));
    on.append(this.flower.el);
  }
  open(yes: boolean): void {
    this.flower.turn(yes, yes ? 0.45 : 0.7);
  }
}

/** The stem of the journey, from the edge of the screen: what has been walked is in flower. */
const STEM = { long: 130, out: 12, high: 22, y: 14 } as const;
const stemLine = lineThrough([
  [STEM.long + STEM.out, 0],
  [STEM.long + 2, 8],
  [STEM.long - 10, STEM.y - 1],
  [STEM.long / 2, STEM.y],
  [1, STEM.y - 1],
]);
/** What the bar of the journey measures. The day of the village also ends with a night. */
export type Route = 'road' | 'pass' | 'last' | 'stop' | 'won';
/** In flower by day, red as embers the last night, and gold once the sun is up. */
const FLOWERS = [PINK[2], GOLD[3]] as const;
const WALKED: Readonly<Record<Route, readonly [string, string]>> = {
  road: FLOWERS,
  pass: FLOWERS,
  stop: FLOWERS,
  last: [RAMPS.fire[0], RAMPS.fire[2]],
  won: [GOLD[2], CREAM],
};

export class Trip {
  private readonly walked: HTMLElement;
  private readonly goal: Blossom;
  private readonly beast: HTMLElement;

  constructor(route: HTMLElement, walked: HTMLElement, dusk: HTMLElement, goal: HTMLElement) {
    this.walked = walked;
    this.beast = document.createElement('u');
    this.beast.append(still(walker()));
    const stem = new Growth(STEM.long + STEM.out, STEM.high).root({ line: stemLine, wide: [3, 1.7], tones: VINE });
    stem
      .leaf(104, STEM.y + 1, 2.2, 7, VINE)
      .leaf(52, STEM.y - 2, -2.4, 6, VINE)
      .leaf(24, STEM.y + 1, 2.4, 6, VINE);
    route.prepend(still(stem));
    route.append(this.beast);
    dusk.append(still(moon(4.6)));
    this.goal = new Blossom(goal, 5, 9.5, RED, 7);
    // What waits at the end of the pass, and of the last night. style.css shows one of the three.
    goal.append(still(moon(8)), still(flowerOf(9.5, GOLD, 10, CREAM)));
  }

  setRoute(route: Route): void {
    const flowers = new Growth(STEM.long, STEM.high);
    for (let i = 6; i < stemLine.length; i += 6) {
      const [x, y] = stemLine[i];
      if (x > STEM.long - 10) continue;
      flowers.disc(x, y, 2.2, RAMPS.leaf[0]);
      flowers.disc(x, y, 1.2, WALKED[route][(i / 6) % 2]);
    }
    this.walked.replaceChildren(still(flowers));
  }
  /** From 0 to 1. */
  set(part: number): void {
    this.walked.style.clipPath = `inset(0 ${(1 - part) * 100}% 0 0)`;
    this.beast.style.left = `${part * 100}%`;
  }
  arrive(yes: boolean): void {
    this.goal.open(yes);
  }
}

/** The parts of the journey, one bud each: those that are over are in flower. */
export class Stretches {
  private readonly buds: { el: HTMLElement; flower: Blossom }[];

  constructor(box: HTMLElement) {
    this.buds = Array.from({ length: STRETCHES }, () => {
      const el = document.createElement('b');
      box.append(el);
      return { el, flower: new Blossom(el, 3.2, 6, GOLD, 8) };
    });
  }
  /** `now`: the one where they are, from 0. With all of them over, the one after the last. */
  set(now: number): void {
    this.buds.forEach(({ el, flower }, i) => {
      flower.open(i < now);
      el.classList.toggle('on', i === now);
    });
  }
}

/** The life of whoever plays, in leaves: each one that is dry is that much less of it, and the last one withers little by little. */
const LEAVES = 10;
/** The stalk, in its picture, and where each leaf goes: up and down in turns. See `.bar.me`, in style.css. */
const STALK: readonly Point[] = [
  [3, 33],
  [4, 18],
  [12, 11],
  [60, 9],
  [118, 11],
];
/** Where it comes out of the stalk, in the picture of each leaf. */
const SIDES = [
  { y: 11, angle: -0.8 },
  { y: 2, angle: 0.7 },
] as const;
const stalk = (): Growth => new Growth(120, 33).root({ line: lineThrough(STALK), wide: [2.6, 1.2], tones: VINE });
/** Whose it is: a bow of their colour, tied where the stalk bends, and over it their hat with their shape. */
function tokenOf(player: number): HTMLElement {
  // It starts 2 over the stalk: see `.token`, in style.css.
  const one = still(hat(bow(new Growth(19, 25), 0, 13, player), 1, 0, player));
  one.classList.add('token');
  return one;
}
/** Over itself in ink, which goes out of it that much, in a picture with as much more at each side. */
function inInk(one: Growth, out: number): Growth {
  const more = Math.ceil(out),
    all = new Growth(one.width + 2 * more, one.height + 2 * more);
  const each = (put: (x: number, y: number, i: number) => void): void =>
    one.pixels.forEach((pixel, i) => {
      if (pixel !== 0) put((i % one.width) + more, Math.floor(i / one.width) + more, i);
    });
  each((x, y) => all.disc(x, y, out, INK));
  each((x, y, i) => (all.pixels[y * all.width + x] = one.pixels[i]));
  return all;
}
export class LeafBar {
  private readonly leaves: HTMLElement[];
  private token: HTMLElement;
  private mine = 0;
  private life = 0;

  constructor(box: HTMLElement) {
    // Those of whoever is about to fall are red, and the one that withers is dry: style.css shows one of the three.
    this.leaves = Array.from({ length: LEAVES }, (_, i) => {
      const one = document.createElement('b'),
        { y, angle } = SIDES[i % 2];
      one.style.setProperty('--at', String(i));
      one.append(...[VINE, HURT, DRY].map((tones) => still(inInk(new Growth(13, 13).leaf(2, y, angle, 11, tones), 1))));
      return one;
    });
    const shade = still(inInk(stalk(), 2));
    shade.classList.add('shade');
    this.token = tokenOf(this.mine);
    box.append(shade, still(stalk()), ...this.leaves, this.token);
  }
  /** It is that of this player. */
  wear(player: number): void {
    if (player === this.mine || !TEAM[player]) return;
    this.mine = player;
    const before = this.token;
    this.token = tokenOf(player);
    before.replaceWith(this.token);
  }
  /** From 0 to 1. Returns the leaf that has lost something, if any. */
  set(life: number): HTMLElement | null {
    const hurt = life < this.life;
    this.life = life;
    this.leaves.forEach((one, i) => {
      const left = life * LEAVES - i;
      one.classList.toggle('off', left <= 0);
      one.classList.toggle('dry', left > 0 && left < 0.99);
      one.style.setProperty('--left', String(Math.max(0, Math.min(1, left))));
    });
    return hurt ? this.leaves[Math.max(0, Math.ceil(life * LEAVES) - 1)] : null;
  }
}

/** How far each place of the store is from the one before it, in its pixels. */
const STEP = 12;
/** What there is in the store, crop by crop, each one in its place. */
export class Beads {
  private readonly rows: CanvasRenderingContext2D[] = [];
  private readonly box: HTMLElement;
  /** Each crop, each one under the ice, and the empty place. */
  private readonly kinds = [
    ...Object.values(CROP_CARDS).map((card) => bead(card.bead)),
    ...Object.values(CROP_CARDS).map((card) => bead(card.bead, true)),
    bead(''),
  ].map(pixelsOf);
  private readonly shown: number[] = [];

  constructor(box: HTMLElement) {
    this.box = box;
    this.fit(BARN);
  }
  /** Those that the team has made room for go in another row, under the ones that were always there. */
  private fit(barn: number): void {
    const fewer = barn < this.shown.length;
    // Another game starts with the usual ones.
    if (fewer) for (const list of [this.rows, this.shown]) list.length = 0;
    if (fewer) this.box.replaceChildren();
    for (let i = this.shown.length; i < barn; i++) this.shown.push(-1);
    while (this.rows.length * BARN < barn) {
      const row = still(new Growth(BARN * STEP + 1, 14));
      this.rows.push(row.getContext('2d')!);
      this.box.append(row);
    }
  }
  /** `barn`: the room that is not taken by what is under the ice, which goes after the rest. */
  set(stock: readonly number[], barn: number, iced: readonly number[] = []): void {
    const units = [...stock, ...stock.map((_, i) => iced[i] ?? 0)];
    let room = barn,
      crop = 0,
      before = 0;
    for (const n of iced) room += n;
    this.fit(room);
    for (let i = 0; i < room; i++) {
      while (crop < units.length && i >= before + units[crop]) before += units[crop++];
      if (this.shown[i] === crop) continue;
      this.shown[i] = crop;
      this.rows[Math.floor(i / BARN)].putImageData(this.kinds[crop], (i % BARN) * STEP, i % 2);
    }
  }
}

/** In its pixels: how long it is, and how high its picture. pages.css knows both: `.stalk`. */
const STALK = { long: 150, high: 17 } as const;

/** What is moved with the mouse or with the arrows: a stalk, green as far as its flower, and dry from there on. */
export function growStalk(slider: HTMLInputElement): void {
  if (slider.parentElement?.className === 'stalk') return;
  const box = document.createElement('span'),
    full = document.createElement('i'),
    flower = document.createElement('u');
  const line = lineThrough([
    [1, 10],
    [STALK.long * 0.3, 8],
    [STALK.long * 0.62, 10],
    [STALK.long - 2, 8],
  ]);
  const green = new Growth(STALK.long, STALK.high).root({ line, wide: [2.3, 1.9], tones: VINE });
  for (let i = 14, k = 0; i < line.length - 8; i += 24, k++)
    green.leaf(line[i][0], line[i][1], k % 2 ? 0.75 : -0.75, 7, VINE);
  full.append(still(green));
  flower.append(still(flowerOf(6, PINK, 6)), still(flowerOf(7, GOLD, 7)));
  box.className = 'stalk';
  slider.replaceWith(box);
  box.append(
    still(new Growth(STALK.long, STALK.high).root({ line, wide: [1.1, 0.9], tones: DRY })),
    full,
    flower,
    slider,
  );
  const fill = (): void => box.style.setProperty('--v', String(slider.valueAsNumber / Number(slider.max)));
  slider.addEventListener('input', fill);
  fill();
}
