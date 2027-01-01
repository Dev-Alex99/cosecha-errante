import { ARENA_RX, ARENA_RY, LAST_NIGHT, TICK_RATE, type BossKind, type EnemyKind } from '@ce/shared';
import { BANES } from './entities/banes.ts';
import { RAMPS, INK } from './art/palette.ts';
import { Growth } from './growth/brush.ts';
import { still } from './growth/living.ts';
import { mark } from './page.ts';
import { hasSomeone, touches, type Area, type Scenery, type Sight } from './sight.ts';

// What is said at the edges of the screen while there is a boss, who is where the rest is said: from where the next ones
// come, beside that edge, and at the foot what there is to read.

export type Side = 'left' | 'right' | 'up' | 'down';
/** Where the next ones are about to come over. `boss`: it is one of them that comes back. */
export interface Front {
  x: number;
  y: number;
  side: Side;
  boss?: EnemyKind;
}

/** In px of the page. */
interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
interface Size {
  width: number;
  height: number;
}

/** From the edge of the window, and from anything else. In px. */
const MARGIN = 8;
/** In ms: as long as what it warns of takes to come, and between two looks at what there is around. */
const LASTS = (LAST_NIGHT.warns * 1000) / TICK_RATE,
  LOOKS = 150;
/**
 * All that says something and stays where it is: nothing may be over it. `#mine` can be wider than what there is in it, and
 * in a low window the name of the boss is out of the box of its life.
 */
const OTHERS =
  '#beast, #trip, #bane.on, #bane.on.named > p, #alarm:not(:empty), #notice:not(:empty), #mine > *, #slots, #hint:not(:empty), #cards, #title.show > canvas, #lesson.on, #touch .round';

const isOver = (left: number, top: number, { width, height }: Size, others: readonly Box[]): boolean =>
  others.some((o) => left < o.right && left + width > o.left && top < o.bottom && top + height > o.top);

const within = (n: number, low: number, high: number): number => Math.max(low, Math.min(high, n));

/**
 * Its upper left corner: beside its edge, as near as there is room to where it points to. From the edges of the sides it
 * does not move away while there is room in them, which the buttons for the fingers may not leave; from the other two it
 * does, before it points to somewhere else. What comes out swells, and has room for it unless there is no other place.
 * Null if there is no room for it anywhere.
 */
export const settle = (...where: Where): Corner | null => place(MARGIN - 1, ...where) ?? place(0, ...where);

type Corner = { left: number; top: number };
type Where = [to: { x: number; y: number }, size: Size, side: Side, others: readonly Box[], view: Size];
function place(gap: number, ...[to, { width, height }, side, others, view]: Where): Corner | null {
  const ends = { x: view.width - width - MARGIN, y: view.height - height - MARGIN },
    x = within(to.x - width / 2, MARGIN, ends.x),
    y = within(to.y - height / 2, MARGIN, ends.y),
    isFlat = side === 'left' || side === 'right',
    first = {
      left: side === 'left' ? MARGIN : side === 'right' ? ends.x : x,
      top: isFlat ? y : side === 'up' ? MARGIN : ends.y,
    };
  const lefts = [first.left, ...others.flatMap((o) => [o.left - width - MARGIN, o.right + MARGIN])],
    tops = [first.top, ...others.flatMap((o) => [o.top - height - MARGIN, o.bottom + MARGIN])];
  const around = { width: width + 2 * gap, height: height + 2 * gap };
  let best: typeof first | null = null,
    least = Infinity;
  for (const left of lefts)
    for (const top of tops) {
      const far = (isFlat ? view.height : 2) * Math.abs(left - first.left) + Math.abs(top - first.top);
      if (far >= least || left < MARGIN || left > ends.x || top < MARGIN || top > ends.y) continue;
      if (isOver(left - gap, top - gap, around, others)) continue;
      least = far;
      best = { left, top };
    }
  return best;
}

/** Whether those who climb over are seen there (`climbers`, in entities/passing.ts): along the edge, and a little inside. */
function hasClimbers(area: Area, { x, y, side }: Front): boolean {
  const along = 0.8 * LAST_NIGHT.width;
  return side === 'left' || side === 'right'
    ? touches(area, x, y, 16, ARENA_RY * along + 20, ARENA_RY * along)
    : touches(area, x, y, ARENA_RX * along + 12, 28, 12);
}

const TURNS: Readonly<Record<Side, number>> = { right: 0, down: 1, left: 2, up: 3 };
const SAYS: Readonly<Record<Side, string>> = {
  left: 'por la izquierda',
  right: 'por la derecha',
  up: 'por arriba',
  down: 'por abajo',
};
/** It points there. */
function arrow(side: Side): HTMLCanvasElement {
  const picture = new Growth(13, 13),
    turns = TURNS[side];
  for (const [more, tone] of [
    [1, INK],
    [0, RAMPS.corn[4]],
  ] as const)
    for (let y = -6; y <= 6; y++)
      for (let x = -6; x <= 6; x++) {
        const head = x >= 0 && Math.abs(y) + x <= 5 + more,
          tail = x < 0 && x >= -5 - more && Math.abs(y) <= 1 + more;
        if (!head && !tail) continue;
        const [a, b] = [
          [x, y],
          [-y, x],
          [-x, -y],
          [y, -x],
        ][turns];
        picture.dot(6 + a, 6 + b, tone);
      }
  return still(picture);
}

interface Shown {
  front: Front;
  el: HTMLElement;
  size: Size;
  until: number;
  /** From then on it slides. */
  isPlaced: boolean;
}

export class Edges {
  private shown: Shown[] = [];
  private looked = -Infinity;
  /** When the game stopped, or 0. */
  private held = 0;
  /** What there is to read, and how high it is. */
  private foot = 0;
  private text = '';
  private readonly box = document.createElement('div');
  private readonly banner: HTMLElement;
  /** What there is to read has gone to another place. */
  private readonly moved: () => void;

  constructor(hud: HTMLElement, banner: HTMLElement, moved: () => void) {
    this.banner = banner;
    this.moved = moved;
    this.box.id = 'fronts';
    this.box.role = 'status';
    hud.append(this.box);
  }

  /** One for each side, and the one of whoever comes back before the rest. */
  warn(fronts: readonly Front[]): void {
    const now = performance.now();
    const sides = new Map<Side, Front>();
    for (const one of fronts) if (!sides.has(one.side) || one.boss !== undefined) sides.set(one.side, one);
    this.drop(({ front }) => sides.has(front.side));
    for (const front of sides.values()) {
      const el = document.createElement('div'),
        words = document.createElement('span'),
        heard = document.createElement('span');
      el.className = `front ${front.side}`;
      words.textContent = front.boss === undefined ? '¡Ya vienen!' : BANES[front.boss as BossKind].cry;
      heard.className = 'heard';
      heard.textContent = ` ${SAYS[front.side]}`;
      el.append(words, heard, arrow(front.side));
      this.box.append(el);
      this.shown.push({ front, el, size: el.getBoundingClientRect(), until: now + LASTS, isPlaced: false });
      mark('front', el);
    }
    this.look();
  }

  /** Something around has another size or says something else: it does not wait for the next look. */
  look(): void {
    this.looked = -Infinity;
  }

  /** All of it has another size, or the window has: it is measured again, and goes to its place without sliding. */
  fit(): void {
    this.text = '';
    for (const one of this.shown) {
      one.size = one.el.getBoundingClientRect();
      one.isPlaced = false;
    }
    this.look();
  }

  /** The game stops, or goes on: what comes takes as much longer. */
  hold(on: boolean): void {
    if (on === this.held > 0) return;
    const now = performance.now();
    if (!on) for (const one of this.shown) one.until += now - this.held;
    this.held = on ? now : 0;
  }

  /** In every frame, once it is known where the screen is. It looks around now and then, and its styles do the rest. */
  step(scenery: Scenery, { x, y, scale }: Sight): void {
    const now = performance.now(),
      { banner } = this;
    const isLow = banner.classList.contains('low') && banner.classList.contains('show');
    if (!isLow) this.text = '';
    if (this.shown.length === 0 && !isLow) return;
    if (now - this.looked < LOOKS) return;
    this.looked = now;
    this.drop(({ until }) => now >= until);
    const others: Box[] = Array.from(document.querySelectorAll(OTHERS), (el) => el.getBoundingClientRect()).filter(
      ({ width }) => width > 0,
    );
    if (isLow) {
      const at = this.lay(others);
      if (at) others.push(at);
    }
    const view = { width: innerWidth, height: innerHeight };
    for (const one of this.shown) {
      const { front, el, size } = one;
      const to = { x: (front.x - x) * scale, y: (front.y - y) * scale },
        // With no room for it, over whatever there is: it warns of a danger.
        { left, top } = settle(to, size, front.side, others, view) ?? settle(to, size, front.side, [], view)!;
      el.classList.toggle('slides', one.isPlaced);
      one.isPlaced = true;
      el.style.translate = `${Math.round(left)}px ${Math.round(top)}px`;
      // Whoever plays beside that edge sees what comes, and the words.
      const area = {
        left: x + left / scale,
        top: y + top / scale,
        right: x + (left + size.width) / scale,
        bottom: y + (top + size.height) / scale,
      };
      el.classList.toggle('veiled', hasClimbers(area, front) || hasSomeone(area, scenery));
      others.push({ left, top, right: left + size.width, bottom: top + size.height });
    }
  }

  begin(): void {
    this.drop(() => true);
  }

  /** As wide as what it says: what is said in several lines leaves its leaf as wide as it may be. */
  private trim(): void {
    const { banner } = this;
    if (banner.textContent === this.text) return;
    banner.style.setProperty('--said', 'initial');
    const said = document.createRange();
    said.selectNodeContents(banner);
    banner.style.setProperty('--said', `${Math.ceil(said.getBoundingClientRect().width) + 1}px`);
  }

  /**
   * At the foot, over whatever there is there. While it says the same it only goes up, unless there is something there. Where there is no room for it, as
   * with the cards open in a low window, it goes back to where it is said without a boss, and null.
   */
  private lay(others: readonly Box[]): Box | null {
    this.trim();
    const { banner } = this,
      { left, width, height } = banner.getBoundingClientRect(),
      view = { width: innerWidth, height: innerHeight };
    // In the middle, whatever there is at its sides: from what is in its way, or all but touches it, it only goes up.
    const under = others
        .filter((one) => one.left - MARGIN < left + width && one.right + MARGIN > left)
        .map(({ top, bottom }) => ({ left: -Infinity, top, right: Infinity, bottom })),
      at = settle({ x: left + width / 2, y: innerHeight }, { width, height }, 'down', under, view);
    if (!at) {
      banner.classList.remove('low');
      this.moved();
      return null;
    }
    const before = this.foot,
      isSame = banner.textContent === this.text,
      foot = Math.round(innerHeight - at.top - height);
    const stays = isSame && before > foot && !isOver(left, innerHeight - before - height, { width, height }, others);
    this.foot = stays ? before : foot;
    this.text = banner.textContent;
    if (!isSame || this.foot !== before) {
      banner.style.setProperty('--foot', `${this.foot}px`);
      this.moved();
    }
    const bottom = innerHeight - this.foot;
    return { left, right: left + width, top: bottom - height, bottom };
  }

  private drop(goes: (one: Shown) => boolean): void {
    if (this.shown.length === 0) return;
    this.shown = this.shown.filter((one) => {
      if (goes(one)) one.el.remove();
      return !goes(one);
    });
  }
}
