import './savia.css';
import { SAP, UPGRADES, type RosterEntry } from '@ce/shared';
import { HEART } from '../entities/beast.ts';
import { UPGRADE_CARDS } from '../entities/index.ts';
import type { View } from '../render/view.ts';
import { calm, clamp, picture, type Ending, type Img, type Skin, type Told } from './common.ts';
import { Garden } from './growths.ts';
import { plantTree } from './savia-end.ts';
import { plantCards, plantGame, plantSay, under } from './savia-game.ts';
import { plantName, plantPage, plantRoom } from './savia-page.ts';
import { DARK_LEAF, Root, glow, type RootCut } from './vines.ts';

// Prototype of the interface (#149), second style: there is no interface apart from the beast. Its roots come out of its
// heart, and on them grows all that the game has to say.

const $ = <T extends HTMLElement = HTMLElement>(sel: string): T => document.querySelector<T>(sel)!;

export class Sapling implements Skin {
  readonly view: View;
  readonly garden = new Garden('savia');
  room: { code: string; roster: readonly RosterEntry[]; me: number } | null = null;
  codeShown = '';
  readonly seats: string[] = [];
  /** The game has just begun: the first time, all of it grows from nothing. */
  born = false;
  private page: 'menu' | 'lobby' | 'game' | 'end' | null = null;
  private due = -1;
  private chosen: Element | null = null;
  private readonly opened = new Map<Element, number>();
  private readonly pictures = new Map<string, Img>();
  private readonly roots = new Map<string, Root>();
  private readonly icons = new Map<string, Img | null>();
  private readonly said = document.createElement('p');
  private saysUntil = 0;
  private told: Told | null = null;

  constructor(view: View) {
    this.view = view;
    document.body.classList.add('savia');
    document.body.insertBefore(this.garden.el, $('#hud'));
    this.said.id = 'said';
    $('#hud').append(this.said);
    for (const [id, card] of Object.entries(UPGRADE_CARDS))
      this.icons.set(UPGRADES[Number(id) as 0].name, picture(view.assets, card.icon));
    for (const type of ['pointerover', 'focusin'] as const)
      document.addEventListener(type, (e) => {
        const el = (e.target as Element).closest?.('button, #difficulty label');
        if (el) this.chosen = el;
      });
    addEventListener('resize', () => {
      if (!this.garden.fit()) return;
      this.pictures.clear();
      this.roots.clear();
      if (this.page === 'menu' || this.page === 'lobby') this.grow(true);
    });
  }

  get size(): { w: number; h: number } {
    return { w: this.garden.width, h: this.garden.height };
  }
  /** Where the heart of the beast is on the screen, in these pixels. */
  heart(): { x: number; y: number } {
    const { x, y, scale } = this.view.sight;
    return { x: (-x * scale) / 2, y: ((HEART - 24 - y) * scale) / 2 };
  }
  place(sel: string): { x: number; y: number } {
    const r = $(sel).getBoundingClientRect();
    return { x: r.left / 2, y: r.top / 2 };
  }
  keep(key: string, make: () => Img): Img {
    let img = this.pictures.get(key);
    if (!img) this.pictures.set(key, (img = make()));
    return img;
  }
  root(key: string, cut: () => RootCut): Root {
    let root = this.roots.get(key);
    if (!root) this.roots.set(key, (root = new Root(cut())));
    return root;
  }
  /** How open the flower of that one is. */
  open(el: Element): number {
    return this.opened.get(el) ?? 0;
  }

  // ————— The menu and the room —————

  private grow(again = false): void {
    if (this.page === 'menu') {
      plantPage(this, 'menu', again);
      plantName(this);
    } else if (this.page === 'lobby') {
      plantPage(this, 'lobby', again);
      plantRoom(this);
    }
  }
  menu(open: boolean): void {
    if (!open) return;
    this.page = 'menu';
    this.chosen = $('#solo');
    // The first frame says where the heart is.
    this.due = 2;
  }
  lobby(open: boolean, code: string, roster: readonly RosterEntry[], me: number): void {
    if (!open) return;
    this.room = { code, roster, me };
    document.body.classList.toggle('alone', code === '');
    for (let i = 0; i < 4; i++) {
      const el =
        document.querySelector(`#who${i}`) ??
        $('#seats').appendChild(Object.assign(document.createElement('span'), { id: `who${i}` }));
      el.textContent = roster[i]?.name ?? 'libre';
      el.classList.toggle('free', !roster[i]);
    }
    $('#invite').textContent = code ? new URL(`?sala=${code}`, location.href).href.replace(/^https?:\/\//, '') : '';
    if (this.page !== 'lobby') {
      this.garden.pullAll(0.35, (name) => ['shade', 'canopy', 'trunk'].includes(name));
      this.chosen = $('#go');
    }
    this.page = 'lobby';
    this.due = 2;
  }
  dive(): void {
    if (this.page === 'game') return;
    this.page = 'game';
    this.born = true;
    this.garden.pullAll(0.6);
    const start = this.garden.time;
    this.garden.plant('burst', {
      key: '',
      seconds: 0.4,
      wait: 0,
      paint: () => {},
      live: (g, time) => {
        const t = time - start;
        if (t > 1.5) {
          this.garden.pull('burst', 0.01);
          return;
        }
        const { x, y } = this.heart();
        // All the sap comes back to it, and it beats.
        const k = t < 0.55 ? t / 0.55 : 1 - (t - 0.55) / 0.95;
        glow(g, x, y, 40 + k * 130, '#db6628', k);
        glow(g, x, y, 20 + k * 50, '#ffeb9c', k * 0.9);
      },
    });
    document.body.classList.add('playing');
  }
  title(show: boolean): void {
    if (show) return;
    this.page = null;
    this.garden.pullAll(0.3);
  }

  // ————— In the game —————

  tell(told: Told): void {
    this.told = told;
    document.body.classList.toggle('night', told.s.night);
  }
  team(): void {}
  sap(sap: number, _: number | undefined, waiting: number): void {
    const el = $('#sap');
    el.dataset.drops = String(sap);
    el.dataset.of = String(SAP.opens[0]);
    el.classList.toggle('ready', waiting > 0);
  }
  cards(open: boolean): void {
    if (open) plantCards(this, this.icons);
    else for (let i = 0; i < 3; i++) this.garden.pull(`card${i}`, 0.25);
  }
  say(text: string, seconds: number, tip: boolean): void {
    const night = text.startsWith('Cae la noche'),
      dawn = text.startsWith('Amanece');
    this.said.className = '';
    if (tip || !(night || dawn)) {
      this.garden.pull('say', 0.2);
      this.said.textContent = text;
      this.saysUntil = this.garden.time + seconds;
      return;
    }
    const cut = text.indexOf(': ');
    const big = cut < 0 ? text : text.slice(0, cut);
    this.said.textContent = cut < 0 ? '' : text.slice(cut + 2);
    this.said.className = 'under';
    plantSay(
      this,
      big
        .replace('Cae la noche', 'Noche')
        .replace('Amanece el día', 'Día')
        .replace(/^Amanece.*día/, 'Día'),
      night,
    );
    this.saysUntil = this.garden.time + seconds;
  }
  hush(): void {}
  caption(text: string): void {
    const el = $('#caption');
    if (text) el.textContent = text;
    el.classList.toggle('on', text !== '');
  }

  end(ending: Ending | null): void {
    $('#tale').replaceChildren();
    if (!ending) {
      if (this.page === 'end') this.garden.pullAll(0.4);
      return;
    }
    this.page = 'end';
    this.garden.pullAll(0.3);
    this.said.textContent = '';
    document.body.classList.remove('playing');
    $('#tale').append(plantTree(this, ending));
    this.chosen = $('#go');
  }

  frame(dt: number): void {
    if (this.due > 0 && --this.due === 0) this.grow();
    for (const el of document.querySelectorAll('button, #difficulty label')) {
      const now = this.opened.get(el) ?? 0;
      const to = el === this.chosen || el.querySelector(':checked') ? 1 : 0;
      if (now !== to)
        this.opened.set(el, clamp(now + Math.sign(to - now) * dt * 5, Math.min(now, to), Math.max(now, to)));
    }
    if (this.page === 'game' && this.told) {
      plantGame(this, this.told);
      this.born = false;
      if (this.saysUntil && this.garden.time > this.saysUntil) {
        this.saysUntil = 0;
        this.said.textContent = '';
        this.garden.pull('say', 0.35);
      }
      under(this, 'said', '#said', DARK_LEAF);
      under(this, 'lesson', '#lesson', DARK_LEAF);
    }
    this.garden.step(dt, calm.matches);
  }
}
