import {
  BEAST,
  CROPS,
  Crop,
  DAY_TICKS,
  NIGHT_TICKS,
  TICK_RATE,
  roomIn,
  type RosterEntry,
  type Snapshot,
} from '@ce/shared';
import type { Assets } from './art/atlas.ts';
import { alarmText, storeText } from './alerts.ts';
import { PLAYER_COLORS } from './art/drawings.ts';
import { CROP_CARDS } from './entities/index.ts';
import { pictureOf } from './render/clips.ts';

export const $ = <T extends HTMLElement = HTMLElement>(sel: string): T => document.querySelector<T>(sel)!;

/** La interfaz es DOM, pero solo se toca cuando un valor cambia de verdad. */
export class Hud {
  private readonly cache = new Map<string, string | number | boolean>();
  private readonly slots: { box: HTMLElement; count: HTMLElement }[] = [];
  private bannerTimer = 0;

  constructor(assets: Assets) {
    for (const crop of Object.values(Crop)) {
      const box = document.createElement('div');
      box.className = 'slot';
      const icon = document.createElement('canvas');
      icon.width = icon.height = 16;
      const img = assets.image(pictureOf(CROP_CARDS[crop].pickup));
      icon.getContext('2d')!.drawImage(img, Math.floor((16 - img.width) / 2), Math.floor((16 - img.height) / 2));
      const count = document.createElement('b'),
        label = document.createElement('small');
      label.textContent = `${crop + 1} · ${CROPS[crop].weapon}`;
      box.append(icon, count, label);
      $('#slots').append(box);
      this.slots.push({ box, count });
    }
  }

  private set<T extends string | number | boolean>(key: string, value: T, apply: (v: T) => void): void {
    if (this.cache.get(key) === value) return;
    this.cache.set(key, value);
    apply(value);
  }
  private text(sel: string, value: string): void {
    this.set(sel, value, (v) => {
      $(sel).textContent = v;
    });
  }
  private bar(sel: string, ratio: number, low: boolean): void {
    this.set(`${sel}w`, Math.round(ratio * 200) / 200, (v) => {
      $(`${sel} i`).style.transform = `scaleX(${v})`;
    });
    this.set(`${sel}l`, low, (v) => $(sel).classList.toggle('low', v));
  }

  update(s: Snapshot, me: number, crop: number, hint: string): void {
    const p = s.players.find((q) => q.id === me);
    this.bar('.bar.heart', s.beastHp / BEAST.hp, s.beastHp < BEAST.hp * 0.3);
    this.bar('.bar.food', s.food / BEAST.foodMax, s.food < 20);
    this.bar('.bar.me', (p?.hp ?? 0) / 100, (p?.hp ?? 100) < 30);
    this.set('route', Math.round(s.progress * 200) / 2, (v) => {
      $('#route i').style.transform = `scaleX(${v / 100})`;
      $('#route').setAttribute('aria-valuenow', String(Math.round(v)));
    });
    const left = Math.ceil(((1 - s.clock) * (s.night ? NIGHT_TICKS : DAY_TICKS)) / TICK_RATE);
    this.text(
      '#clock',
      s.food <= 0
        ? '¡La bestia no camina: tiene hambre!'
        : `${s.night ? 'Noche' : 'Día'} ${s.day} · ${s.night ? 'amanece' : 'anochece'} en ${left}s`,
    );
    this.text('#hint', hint);
    this.text('#alarm', alarmText(s));
    this.text('#store', storeText(s.stock));
    this.set('full', roomIn(s.stock) === 0, (v) => $('#store').classList.toggle('full', v));
    this.slots.forEach(({ box, count }, i) => {
      this.set(`c${i}`, s.stock[i], (v) => {
        count.textContent = String(v);
        box.classList.toggle('none', v === 0);
      });
      this.set(`s${i}`, crop === i, (v) => box.classList.toggle('on', v));
    });
  }

  team(players: readonly RosterEntry[], me: number): void {
    $('#team').replaceChildren(
      ...players.map((p) => {
        const li = document.createElement('li');
        li.style.setProperty('--c', PLAYER_COLORS[p.id]);
        li.classList.toggle('off', !p.online);
        li.textContent = p.name + (p.id === me ? ' (tú)' : p.online ? '' : ' (reconectando)');
        return li;
      }),
    );
  }

  banner(text: string, seconds = 2.4): void {
    const el = $('#banner');
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => el.classList.remove('show'), seconds * 1000);
  }
  /** About the connection. It has its own place, so that only the connection can take it away. */
  notice(text: string): void {
    this.text('#notice', text);
  }
  stats(text: string): void {
    this.text('#stats', text);
  }
}
