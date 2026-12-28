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
import { SCREEN_CARDS, type ScreenCard, type ScreenMoment } from './entities/screen.ts';
import { pictureOf } from './render/clips.ts';
import { play } from './sound/audio.ts';

/** Shows and sounds something of the interface, on whatever it is about. */
export function mark(moment: ScreenMoment, on?: HTMLElement): void {
  const { sound, motion }: ScreenCard = SCREEN_CARDS[moment];
  play(sound);
  if (on && motion && motion !== 'css' && !matchMedia('(prefers-reduced-motion: reduce)').matches)
    on.animate(motion.frames, motion.ms);
}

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
      const img = assets.image(pictureOf(CROP_CARDS[crop].pickup.lie));
      icon.getContext('2d')!.drawImage(img, Math.floor((16 - img.width) / 2), Math.floor((16 - img.height) / 2));
      const count = document.createElement('b'),
        label = document.createElement('small');
      label.textContent = `${crop + 1} · ${CROPS[crop].weapon}`;
      box.append(icon, count, label);
      $('#slots').append(box);
      this.slots.push({ box, count });
    }
  }

  /** `before` is undefined the first time: then nothing has changed for whoever looks. */
  private set<T extends string | number | boolean>(key: string, value: T, apply: (v: T, before?: T) => void): void {
    const before = this.cache.get(key) as T | undefined;
    if (before === value) return;
    this.cache.set(key, value);
    apply(value, before);
  }
  private text(sel: string, value: string): void {
    this.set(sel, value, (v) => {
      $(sel).textContent = v;
    });
  }
  private bar(sel: string, ratio: number, low: boolean, moment: ScreenMoment): void {
    this.set(`${sel}w`, Math.round(ratio * 200) / 200, (v) => {
      $(`${sel} i`).style.transform = `scaleX(${v})`;
    });
    this.set(`${sel}l`, low, (v, before) => {
      $(sel).classList.toggle('low', v);
      if (v && before === false) mark(moment, $(sel));
    });
  }

  update(s: Snapshot, me: number, crop: number, hint: string): void {
    const p = s.players.find((q) => q.id === me);
    this.bar('.bar.heart', s.beastHp / BEAST.hp, s.beastHp < BEAST.hp * 0.3, 'heartLow');
    this.bar('.bar.food', s.food / BEAST.foodMax, s.food < 20, 'foodLow');
    this.bar('.bar.me', (p?.hp ?? 0) / 100, (p?.hp ?? 100) < 30, 'lifeLow');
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
    const alarm = alarmText(s);
    this.text('#alarm', alarm);
    this.set('alarm', alarm !== '', (v, before) => {
      if (v && before === false) mark('alarm', $('#alarm'));
    });
    this.text('#store', storeText(s.stock));
    this.set('full', roomIn(s.stock) === 0, (v, before) => {
      $('#store').classList.toggle('full', v);
      if (v && before === false) mark('full', $('#store'));
    });
    this.slots.forEach(({ box, count }, i) => {
      this.set(`c${i}`, s.stock[i], (v, before) => {
        count.textContent = String(v);
        box.classList.toggle('none', v === 0);
        if (before !== undefined) mark(v > before ? 'gain' : 'spend', box);
      });
      this.set(`s${i}`, crop === i, (v) => box.classList.toggle('on', v));
    });
  }

  team(players: readonly RosterEntry[], me: number): void {
    $('#team').replaceChildren(
      ...players.map((p) => {
        const li = document.createElement('li');
        li.style.setProperty('--c', PLAYER_COLORS[p.id]);
        li.dataset.mark = String(p.id);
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
    mark('banner', el);
    clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => el.classList.remove('show'), seconds * 1000);
  }
  /** About the connection. It has its own place, so that only the connection can take it away. */
  notice(text: string): void {
    this.set('notice', text, (v, before) => {
      $('#notice').textContent = v;
      if (before !== undefined && (v === '') !== (before === '')) mark(v ? 'offline' : 'online', $('#notice'));
    });
  }
  /** On the crop in the hand. */
  hand(moment: 'choose' | 'denied' | 'last', crop: number): void {
    mark(moment, this.slots[crop].box);
  }
  stats(text: string): void {
    this.text('#stats', text);
  }
}
