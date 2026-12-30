import '@fontsource/jersey-25/latin-400.css';
import '@fontsource/jersey-10/latin-400.css';
import './bordado.css';
import { BARN, BEAST, UPGRADES, type RosterEntry } from '@ce/shared';
import { CROP_CARDS } from '../entities/index.ts';
import type { View } from '../render/view.ts';
import { Cloth, Pattern, type Weave } from './cloth.ts';
import { calm, clamp, picture, type Ending, type Img, type Skin, type Told } from './common.ts';
import { drawBig } from './bordado-big.ts';
import { tapestry } from './bordado-end.ts';
import { JERSEY_10, JERSEY_15, JERSEY_25 } from './fonts.ts';
import * as M from './motifs.ts';
import { MOON_TONES, RED_TONES, relief } from './relief.ts';

// Prototype of the interface (#149), first style: whoever lives on the beast embroiders each journey, and all that the
// game says is sewn on that cloth, stitch by stitch.

const $ = <T extends HTMLElement = HTMLElement>(sel: string): T => document.querySelector<T>(sel)!;
/** Where a thread is still missing, on each cloth. */
const DOTS = { linen: '#c39d84', indigo: '#54497e', red: '#c9506a', gold: '#a5613a' } as const;

export async function bordado(view: View): Promise<Skin> {
  await Promise.all(
    [`41px ${JERSEY_25}`, `19px ${JERSEY_10}`, `27px ${JERSEY_15}`].map((f) => document.fonts.load(f, 'Aa1')),
  );
  document.body.classList.add('bordado');
  document.body.style.setProperty('--p', String(P));
  return new Embroidery(view);
}

/** Of a stitch in the game: on a low screen, smaller. */
const P = innerHeight < 560 ? 2 : 3;

export class Embroidery implements Skin {
  readonly view: View;
  private time = 0;
  private readonly cloths = new Set<Cloth>();
  private night = false;
  private readonly sewn = new Map<string, string>();
  // The big one, of the menu and the room.
  private readonly manto = document.createElement('div');
  big!: Cloth;
  page: 'menu' | 'lobby' | null = null;
  stepOf = 0;
  room: { code: string; roster: readonly RosterEntry[]; me: number } | null = null;
  private rolled: { at: number; up: boolean } | null = null;
  // In the game.
  private readonly beast = this.patch({ w: 78, h: 26, torn: { right: 3, bottom: 1 } }, '#beast', 'pBeast');
  private readonly trip = this.patch({ w: 104, h: 36, torn: { left: 3, bottom: 2 } }, '#trip', 'pTrip');
  private readonly mine = this.patch({ w: 78, h: 26, torn: { right: 3, top: 1 } }, '#mine', 'pMine');
  private readonly slots: { box: HTMLElement; cloth: Cloth }[] = [];
  private readonly ribbon = document.createElement('div');
  private band: Cloth | null = null;
  private bandEnds = 0;
  private readonly cardCloths: Cloth[] = [];
  private tapestry: Cloth | null = null;
  private readonly needle: Img;

  constructor(view: View) {
    this.view = view;
    const pin = new Pattern(9, 9).stamp(M.NEEDLE, 0, 0);
    this.needle = document.createElement('canvas');
    this.needle.className = 'needle';
    this.needle.width = this.needle.height = 9;
    const g = this.needle.getContext('2d')!;
    pin.cells.forEach((c, i) => {
      if (!c) return;
      g.fillStyle = c;
      g.fillRect(i % 9, Math.floor(i / 9), 1, 1);
    });
    this.manto.id = 'manto';
    document.body.insertBefore(this.manto, $('#hud'));
    this.ribbon.id = 'ribbon';
    $('#hud').prepend(this.ribbon);
    document.body.append(this.needle);
    this.hang();
    addEventListener('resize', () => this.hang());
    document.querySelectorAll<HTMLElement>('.slot').forEach((box) => {
      const cloth = new Cloth({ w: 34, h: 28, p: P, torn: { bottom: 1, left: 1, right: 1 } });
      this.cloths.add(cloth);
      box.prepend(cloth.el);
      this.slots.push({ box, cloth });
    });
  }

  private patch(cut: ConstructorParameters<typeof Cloth>[0], into: string, id: string): Cloth {
    const cloth = new Cloth({ ...cut, p: P });
    cloth.el.id = id;
    cloth.el.classList.add('patch');
    $(into).prepend(cloth.el);
    this.cloths.add(cloth);
    return cloth;
  }

  // ————— The big cloth —————

  private hang(): void {
    const h = Math.ceil(innerHeight / 3) + 1;
    if (this.big?.h === h) return;
    if (this.big) this.cloths.delete(this.big);
    this.big = new Cloth({ w: 162, h, torn: { bottom: 2 }, fringe: 6 });
    this.cloths.add(this.big);
    this.manto.replaceChildren(this.big.el, Object.assign(document.createElement('i'), { className: 'rod' }));
    if (this.page) this.big.sew(drawBig(this));
  }

  menu(open: boolean): void {
    if (open) {
      this.page = 'menu';
      this.manto.hidden = false;
      this.big.sew(new Pattern(this.big.w, this.big.h));
      this.unroll();
      this.big.sew(drawBig(this), 1.5, 0.15);
    }
  }
  lobby(open: boolean, code: string, roster: readonly RosterEntry[], me: number): void {
    if (!open) return;
    const first = this.page !== 'lobby';
    this.page = 'lobby';
    this.room = { code, roster, me };
    document.body.classList.toggle('alone', code === '');
    this.big.sew(drawBig(this), first ? 0.9 : 0.6);
    for (let i = 0; i < 4; i++) {
      const el =
        ($(`#who${i}`) as HTMLElement | null) ??
        $('#seats').appendChild(Object.assign(document.createElement('span'), { id: `who${i}` }));
      el.textContent = roster[i]?.name ?? 'libre';
      el.classList.toggle('free', !roster[i]);
    }
    $('#invite').textContent = code ? new URL(`?sala=${code}`, location.href).href.replace(/^https?:\/\//, '') : '';
  }
  /** It falls from its stick. */
  private unroll(): void {
    if (!calm.matches)
      this.manto.animate([{ clipPath: 'inset(0 -20px 100% -20px)' }, { clipPath: 'inset(0 -20px 0 -20px)' }], {
        duration: 700,
        easing: 'cubic-bezier(.16,1,.3,1)',
      });
  }
  dive(): void {
    if (this.page === null) return;
    this.page = null;
    this.rolled = { at: this.time, up: true };
    document.body.classList.add('playing');
    this.sewn.clear();
    for (const c of [this.beast, this.trip, this.mine, ...this.slots.map(({ cloth }) => cloth)])
      c.sew(new Pattern(c.w, c.h));
  }
  title(show: boolean): void {
    this.manto.hidden = !show;
    if (!show) this.page = null;
  }

  // ————— In the game —————

  private once(key: string, value: string, sew: () => void): void {
    if (this.sewn.get(key) === value) return;
    this.sewn.set(key, value);
    sew();
  }

  tell(told: Told): void {
    const { s, me, crop } = told;
    if (s.night !== this.night) {
      this.night = s.night;
      document.body.classList.toggle('night', s.night);
      for (const c of [this.beast, this.trip, this.mine, ...this.slots.map(({ cloth }) => cloth)])
        c.dye(s.night ? 'indigo' : 'linen');
      this.sewn.clear();
    }
    if (!document.body.classList.contains('playing')) return;
    const weave: Weave = s.night ? 'indigo' : 'linen';
    const born = this.rolled ? 0.6 : 0;
    const fast = born ? 0.7 : 0.18;
    // Its life in halves of a heart, and its food in cobs.
    const life = Math.ceil((s.beastHp / BEAST.hp) * 18 - 0.01),
      food = Math.ceil((s.food / BEAST.foodMax) * 9 - 0.05);
    this.once('beast', `${life} ${food} ${s.content} ${s.food > BEAST.wellFed} ${weave}`, () => {
      const p = new Pattern(this.beast.w, this.beast.h);
      for (let i = 0; i < 9; i++) {
        const x = 4 + i * 8;
        p.stamp(M.HEART_EMPTY, x, 4, DOTS[weave]);
        if (life >= i * 2 + 2) p.stamp(M.HEART, x, 4);
        else if (life === i * 2 + 1) p.stamp(M.HEART_LEFT, x, 4);
        p.stamp(M.COB_EMPTY, x, 15, DOTS[weave]);
        if (food > i) p.stamp(M.COB, x, 15);
      }
      // Past each mark, what it gives.
      if (s.content) p.stamp('p.p .y. p.p', 4 + 4 * 8 + 6, 12);
      if (s.food > BEAST.wellFed) p.stamp('r.r. .r.r r.r.', 4 + 6 * 8 + 6, 12);
      this.beast.sew(p, fast, born);
    });
    const at = Math.round(s.progress * 78),
      dusk = Math.round(told.dusk * 78);
    this.once('trip', `${at} ${dusk} ${told.arrives} ${weave}`, () => {
      const p = new Pattern(this.trip.w, this.trip.h);
      const [x0, y] = [10, 15];
      for (let x = 0; x < 84; x++) {
        const v = y + Math.round(Math.sin(x * 0.19) * 1.4);
        if (x <= at) p.dot(x0 + x, v, x % 4 === 3 ? 'O' : 'r').dot(x0 + x, v + 1, 'R');
        else if (x % 4 < 2) p.dot(x0 + x, v, DOTS[weave]);
      }
      p.stamp(M.PASS, 88, 7);
      if (told.arrives) p.stamp('y.y.y ..... y...y', 92, 2);
      else p.stamp(M.MOON, clamp(dusk + x0, 14, 80), 4, weave === 'indigo' ? 'Y' : 'B');
      p.stamp(M.TURTLE, x0 + at - 6, y - 7);
      this.trip.sew(p, fast, born);
    });
    this.text('#clock', `${s.night ? 'Noche' : 'Día'} ${s.day}`);
    const mine = s.players.find((q) => q.id === me);
    const leaves = Math.ceil((mine?.hp ?? 0) / 11.2),
      store = s.stock.flatMap((n, i) => Array.from({ length: n }, () => i)).slice(0, BARN);
    this.once('mine', `${leaves} ${store.join('')} ${told.tight} ${weave}`, () => {
      const p = new Pattern(this.mine.w, this.mine.h);
      for (let i = 0; i < 9; i++)
        p.stamp(
          leaves > i ? M.LEAF : M.LEAF_EMPTY,
          4 + i * 8,
          4,
          leaves > i ? (leaves < 4 ? 'o' : undefined) : DOTS[weave],
        );
      for (let i = 0; i < BARN; i++) {
        const x = 4 + i * 7;
        if (i < store.length) p.stamp(M.CROPS[store[i]], x, 15);
        else p.stamp(M.EMPTY, x, 15, DOTS[weave]);
      }
      if (told.tight) p.frieze('rr.', 23, 4, 74).frieze('rr.', 12, 4, 74);
      this.mine.sew(p, fast, born && born + 0.2);
    });
    this.slots.forEach(({ box, cloth }, i) => {
      const n = s.stock[i],
        on = crop === i;
      box.classList.toggle('on', on);
      this.once(`slot${i}`, `${n} ${on} ${weave}`, () => {
        cloth.dye(on ? (weave === 'indigo' ? 'linen' : 'indigo') : weave, true);
        const own: Weave = on ? (weave === 'indigo' ? 'linen' : 'indigo') : weave;
        const p = new Pattern(cloth.w, cloth.h);
        if (on) p.hem(own === 'indigo' ? 'y' : 'r', 1, 2, 1);
        else p.hem(DOTS[weave], 1, 2, 2);
        const icon = picture(this.view.assets, CROP_CARDS[i as 0].pickup.lie.clip);
        if (icon)
          p.image(
            icon,
            3 + Math.round((16 - icon.width) / 2),
            3 + Math.round((15 - icon.height) / 2),
            n ? {} : { only: DOTS[own] },
          );
        p.text(String(n), JERSEY_10, 19, 30, 15, n ? (own === 'indigo' ? 'Y' : on ? 'R' : 'k') : DOTS[own], 'right');
        cloth.sew(p, born ? 0.5 : 0, born && born + 0.3 + i * 0.1);
      });
    });
  }
  private text(sel: string, value: string): void {
    const el = $(sel);
    if (el.dataset.said !== value) el.dataset.said = value;
  }
  team(): void {}
  sap(sap: number, next: number | undefined, waiting: number): void {
    const el = $('#sap');
    el.dataset.drops = next === undefined ? String(sap) : `${sap}/${next}`;
    el.classList.toggle('ready', waiting > 0);
  }

  cards(open: boolean): void {
    if (!open) return;
    document.querySelectorAll<HTMLElement>('#cards button').forEach((button, i) => {
      if (button.hidden) return;
      let cloth = this.cardCloths[i];
      if (!cloth) {
        this.cardCloths[i] = cloth = new Cloth({ w: 70, h: 72, torn: { bottom: 2 }, fringe: 4 });
        this.cloths.add(cloth);
        button.append(cloth.el);
      }
      const name = button.querySelector('b')!.textContent;
      const id = Object.entries(UPGRADES).find(([, u]) => u.name === name)?.[0];
      const icon = this.icons.get(Number(id));
      const p = new Pattern(70, 72);
      // A wreath around it, of what it is about.
      for (let a = 0; a < 26; a++) {
        const t = (a / 26) * Math.PI * 2,
          x = 35 + Math.cos(t) * 19,
          y = 20 + Math.sin(t) * 15;
        const c = a % 4 === 0 ? (['r', 'y', 'o'][i] as string) : a % 2 ? 'g' : 'G';
        p.dot(Math.round(x), Math.round(y), c)
          .dot(Math.round(x) + 1, Math.round(y), c)
          .dot(Math.round(x), Math.round(y) + 1, c);
        if (a % 4 === 0)
          p.dot(Math.round(x) - 1, Math.round(y), c)
            .dot(Math.round(x), Math.round(y) - 1, c)
            .dot(Math.round(x), Math.round(y), 'Y');
      }
      if (icon) p.image(icon, 35 - (icon.width >> 1), 20 - (icon.height >> 1));
      p.frieze('rr.', 40, 6, 64);
      cloth.sew(new Pattern(70, 72));
      cloth.sew(p, 0.55, 0.12 + i * 0.12);
    });
  }
  /** By the id of the upgrade. */
  readonly icons = new Map<number, Img | null>();

  // ————— Large letters —————

  say(text: string, seconds: number, tip: boolean): void {
    const [big, small = ''] =
      text.includes(': ') && !tip ? [text.slice(0, text.indexOf(': ')), text.slice(text.indexOf(': ') + 2)] : [text];
    const night = big.startsWith('Cae la noche'),
      dawn = big.startsWith('Amanece') || big.startsWith('Día');
    const words = big.replace('Cae la noche', 'Noche').replace('Amanece el día', 'Día');
    const probe = document.createElement('canvas').getContext('2d')!;
    probe.font = `41px ${JERSEY_25}`;
    const wide = Math.ceil(probe.measureText(words).width) + 20;
    const plain = tip || !(night || dawn) || wide * 3 > innerWidth * 0.92 || seconds <= 1;
    this.ribbon.className = plain ? 'plain' : 'grand';
    this.ribbon.replaceChildren();
    if (this.band) this.cloths.delete(this.band);
    this.band = null;
    this.bandEnds = this.time + seconds;
    if (plain) {
      this.ribbon.append(Object.assign(document.createElement('p'), { textContent: text }));
      this.open(0.22);
      return;
    }
    const weave: Weave = night ? 'indigo' : big.includes('despierta') ? 'red' : 'linen';
    const w = Math.ceil(innerWidth / 3) + 2;
    const cloth = (this.band = new Cloth({ w, h: 46, weave, torn: { top: 1, bottom: 2 } }));
    this.cloths.add(cloth);
    const p = new Pattern(w, 46);
    const c = w >> 1;
    p.frieze(M.TOPPING, 2, 0, w).frieze(M.TOPPING, 38, 0, w, 6);
    const width = relief(p, words, c, 31, weave === 'linen' ? RED_TONES : MOON_TONES, { at: 'center' });
    for (const side of [-1, 1]) {
      const from = c + side * (width / 2 + 10);
      const put = (rows: string, i: number, dy = 0, only?: string): unknown => {
        const n = rows.trim().split(/\s+/)[0].length;
        return p.stamp(rows, Math.round(from + side * i - (side < 0 ? n : 0)), 18 + dy, only);
      };
      put(night ? M.MOON : dawn ? M.SUN : M.FLOWER, 0, 0, night ? 'Y' : undefined);
      for (let i = 0; i < 9; i++)
        put(night ? M.TICK : dawn ? M.LANDS[i % 3] : M.CROPS[i % 3], 16 + i * 18, night ? (i % 2) * 3 : -1);
    }
    this.ribbon.append(cloth.el);
    if (small) this.ribbon.append(Object.assign(document.createElement('p'), { textContent: small }));
    cloth.sew(p, 0.75, 0.22);
    this.open(0.34);
  }
  /** It is unrolled from the middle, or pulled from one side. */
  private open(seconds: number): void {
    if (calm.matches) return;
    this.ribbon.animate([{ clipPath: 'inset(0 50% 0 50%)' }, { clipPath: 'inset(0 0 0 0)' }], {
      duration: seconds * 1000,
      easing: 'cubic-bezier(.16,1,.3,1)',
    });
  }
  hush(): void {}
  caption(text: string): void {
    const el = $('#caption');
    el.replaceChildren();
    if (!text) return;
    const probe = document.createElement('canvas').getContext('2d')!;
    probe.font = `27px ${JERSEY_15}`;
    const w = Math.ceil(probe.measureText(text).width) + 26;
    const cloth = new Cloth({ w, h: 30, p: 3, torn: { left: 3, right: 3 } });
    this.cloths.add(cloth);
    cloth.sew(new Pattern(w, 30));
    cloth.sew(new Pattern(w, 30).text(text, JERSEY_15, 27, w / 2, 22, 'k', 'center') as unknown as Pattern, 0.6);
    el.append(cloth.el);
  }

  end(ending: Ending | null): void {
    const box = $('#tale');
    box.replaceChildren();
    if (this.tapestry) this.cloths.delete(this.tapestry);
    this.tapestry = null;
    if (!ending) return;
    document.body.classList.remove('playing');
    this.page = null;
    const tale = tapestry(this.view.assets, ending);
    this.tapestry = tale.cloth;
    this.cloths.add(tale.cloth);
    box.append(...tale.parts);
  }

  // ————— Each frame —————

  frame(dt: number): void {
    this.time += dt;
    let needle: { cloth: Cloth } | null = null;
    for (const c of this.cloths) {
      c.step(dt);
      if (c.busy && c.needle && c.el.isConnected && c.w > 60) needle = { cloth: c };
    }
    // The beast of the menu walks, and with it the land it is sewn on.
    if (this.page && !this.big.busy && !calm.matches) {
      const step = Math.floor(this.time * 1.6);
      if (step !== this.stepOf) {
        this.stepOf = step;
        this.big.sew(drawBig(this));
      }
    }
    if (this.rolled) {
      const k = clamp((this.time - this.rolled.at) / 0.95);
      const e = k * k * (3 - 2 * k);
      const h = this.big.h * 3;
      this.manto.style.clipPath = `inset(0 -20px ${e * h}px -20px)`;
      this.manto.style.setProperty('--roll', `${(1 - e) * h}px`);
      this.manto.classList.toggle('rolling', k < 1);
      this.manto.hidden = k >= 1;
      if (this.time - this.rolled.at > 2.2) this.rolled = null;
    }
    if (this.bandEnds && this.time > this.bandEnds) {
      this.bandEnds = 0;
      const gone = this.ribbon.animate([{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 0 0 100%)' }], {
        duration: calm.matches ? 1 : 320,
        easing: 'cubic-bezier(.7,0,.84,0)',
      });
      const { band } = this;
      gone.addEventListener('finish', () => {
        if (this.bandEnds) return;
        this.ribbon.replaceChildren();
        if (band) this.cloths.delete(band);
      });
    }
    const pin = needle?.cloth;
    this.needle.hidden = !pin || calm.matches;
    if (pin) {
      const box = pin.el.getBoundingClientRect();
      const jab = Math.sin(this.time * 60) * 3;
      this.needle.style.translate = `${Math.round(box.left + pin.needle!.x + jab)}px ${Math.round(box.top + pin.needle!.y - 24 - jab)}px`;
    }
  }
}
