import { TextureSource, type Sprite } from 'pixi.js';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import {
  BEAST,
  Btn,
  Building,
  Crop,
  Deed,
  EnemyKind,
  Ev,
  Guest,
  MOUTH,
  PLOTS,
  RUINS,
  SONG,
  Stage,
  computeStats,
  runState,
  type GuestId,
  type RunState,
  type World,
} from '@ce/shared';
import { DeedNews } from '../src/deeds.ts';
import { cardOf } from '../src/entities/events.ts';
import { ROUND, SING } from '../src/entities/song.ts';
import { TILL_BITE, TOSS } from '../src/entities/toss.ts';
import { GuestChoice, TOLD, guestsToChoose, paintGuest } from '../src/guest-choice.ts';
import { mouthAt } from '../src/hint.ts';
import type { Fx } from '../src/render/fx.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import { createFrame, type FrameData } from '../src/render/moment.ts';
import { Songs } from '../src/render/songs.ts';
import { Fake } from './fake.ts';
import { packedClips } from './packed.ts';
import { table } from './table.ts';

const heard: { cue: string; x?: number; maker?: number }[] = [],
  hushed: number[] = [];
vi.mock('../src/sound/audio.ts', () => ({
  play: (cue: string, from: { x?: number; maker?: number } = {}) => void heard.push({ cue, ...from }),
  silence: (maker: number) => void hushed.push(maker),
  setScene() {},
  prepare() {},
  listenFrom() {},
}));
beforeEach(() => {
  vi.stubGlobal('document', { hidden: false });
  heard.length = hushed.length = 0;
});
const cues = (): string[] => heard.map(({ cue }) => cue);

/** As far from the mouth as it can be thrown from, where there is no plot. */
const AFAR = { x: MOUTH.x - 50, y: MOUTH.y + 92 };
/** Both players of the table go as that one, and stand there. */
function sit(guest: GuestId, at: { x: number; y: number }) {
  const t = table();
  const w = t.host.world;
  Object.assign(w, { enemies: [], food: 40 });
  w.stock.fill(5);
  for (const p of w.players.values()) {
    p.guest = guest;
    Object.assign(p.mover, at);
  }
  t.game.welcome(0, 2);
  t.game.updateRun(runState(w, 0));
  t.deliver(6);
  heard.length = t.shown.length = 0;
  return { ...t, w };
}

/** A beast that is whole and content, for only what it is given to change it, with that food. */
function full(w: World, food: number, deliver: (ticks: number) => void): void {
  Object.assign(w, { food: 90, content: true, beastHp: BEAST.hp });
  deliver(30);
  w.food = food;
}

describe('dar de comer desde lejos', () => {
  it('sale de la mano en el acto, y la bestia muerde cuando llega, una sola vez', () => {
    const { controls, deliver, shown, host } = sit(Guest.Muleteer, AFAR);
    controls.buttons = Btn.Interact;
    deliver(1);
    expect(shown).toContain(TOSS);
    expect(heard.find(({ cue }) => cue === 'toss')!.x).toBeCloseTo(AFAR.x, 0);
    expect(cues()).not.toContain('feed');
    controls.buttons = 0;
    deliver(TILL_BITE + 2);
    expect(cues().filter((cue) => cue === 'feed')).toHaveLength(1);
    // The news of it come later, and nothing is seen twice.
    deliver(20);
    expect(cues().filter((cue) => cue === 'toss' || cue === 'feed')).toEqual(['toss', 'feed']);
    expect(host.world.stock[Crop.Corn]).toBe(4);
  });

  it('el de otro sale de donde está quien lo lanza', () => {
    const { host, w, deliver } = sit(Guest.Muleteer, AFAR);
    const other = w.players.get(1)!;
    other.mover.x += 30;
    deliver(6);
    host.input(1, { seq: 1, mx: 0, my: 0, ax: 0, ay: 0, buttons: Btn.Interact, crop: 0 });
    deliver(24);
    expect(heard.filter(({ cue }) => cue === 'toss' || cue === 'feed').map(({ cue }) => cue)).toEqual(['toss', 'feed']);
    expect(heard.find(({ cue }) => cue === 'toss')!.x).toBeGreaterThan(AFAR.x + 20);
  });

  it('si dos lanzan lo mismo a la vez, cada uno ve una vez el suyo y una vez el del otro', () => {
    const { host, w, controls, deliver } = sit(Guest.Muleteer, AFAR);
    w.players.get(1)!.mover.x += 30;
    deliver(6);
    controls.buttons = Btn.Interact;
    host.input(1, { seq: 1, mx: 0, my: 0, ax: 0, ay: 0, buttons: Btn.Interact, crop: 0 });
    deliver(1);
    controls.buttons = 0;
    deliver(40);
    expect(w.stock[Crop.Corn]).toBe(3);
    const from = heard.filter(({ cue }) => cue === 'toss').map(({ x }) => Math.round(x! - AFAR.x));
    expect(from).toEqual([0, 30]);
  });

  it('con la tecla abajo, ni se ve ni se gasta otra', () => {
    const { w, controls, deliver, shown } = sit(Guest.Muleteer, AFAR);
    const tosses = () => shown.filter((act) => act === TOSS).length;
    controls.buttons = Btn.Interact;
    deliver(40);
    expect([tosses(), w.stock[Crop.Corn]]).toEqual([1, 4]);
    controls.buttons = 0;
    deliver(2);
    controls.buttons = Btn.Interact;
    deliver(40);
    expect([tosses(), w.stock[Crop.Corn]]).toEqual([2, 3]);
  });

  it('lo que el servidor no hizo no llega a la boca', () => {
    const { w, controls, deliver, shown } = sit(Guest.Muleteer, AFAR);
    w.stock.fill(0);
    controls.buttons = Btn.Interact;
    deliver(1);
    expect(shown).toContain(TOSS);
    controls.buttons = 0;
    deliver(TILL_BITE + 30);
    expect(cues()).not.toContain('feed');
    expect(hushed).toContain(heard.find(({ cue }) => cue === 'toss')!.maker);
  });

  it('lo que no le cabe lo rechaza cuando le llega, y no al lanzarlo', () => {
    for (const who of [0, 1]) {
      const { w, host, controls, deliver, shown } = sit(Guest.Muleteer, AFAR);
      full(w, 99.1, deliver);
      deliver(4);
      heard.length = shown.length = 0;
      const press = (buttons: number): void => {
        if (who === 0) controls.buttons = buttons;
        else host.input(1, { seq: w.tick, mx: 0, my: 0, ax: 0, ay: 0, buttons, crop: Crop.Corn });
      };
      const beast = (): unknown[] => shown.flatMap((act) => act.beast ?? []);
      press(Btn.Interact);
      while (!cues().includes('toss')) deliver(1);
      press(0);
      deliver(TILL_BITE - 1);
      expect(beast()).toEqual([]);
      deliver(20);
      expect(beast()).toEqual(['refuse']);
      expect(shown.find((act) => act.beast)).toMatchObject({ show: null, clip: 'full-beast.cornCrumbs' });
      expect(cues()).toContain('beastFull');
      expect(cues()).not.toContain('feed');
    }
  });

  it('lo que le cabía se lo come, aunque al llegarle ya esté llena con eso', () => {
    const { w, controls, deliver, shown } = sit(Guest.Muleteer, AFAR);
    full(w, 96, deliver);
    deliver(4);
    shown.length = 0;
    controls.buttons = Btn.Interact;
    deliver(2);
    expect(w.food).toBeGreaterThan(98.5);
    controls.buttons = 0;
    deliver(30);
    expect(shown.flatMap((act) => act.beast ?? [])).toEqual(['eat']);
  });

  it('la fruta acaba en la boca, salga de donde salga', () => {
    const ends = [AFAR, { x: 120, y: -90 }].map(({ x, y }) => {
      let end = { x: 0, y: 0 };
      const add = (_: string, x0: number, y0: number, { vx = 0, vy = 0, g = 0, life = 0 }) => {
        end = { x: x0 + vx * life, y: y0 + vy * life + (g * life * life) / 2 };
      };
      TOSS.show!({ add } as unknown as Fx, x, y, Crop.Corn);
      return end;
    });
    expect(ends[0].x).toBeCloseTo(ends[1].x);
    expect(ends[0].y).toBeCloseTo(ends[1].y);
    expect(ends[0].x).toBeGreaterThan(MOUTH.x);
  });

  it('la pista lo dice solo donde se puede, y una parcela va antes', () => {
    const { w, hints } = sit(Guest.Muleteer, AFAR);
    expect(hints.at(-1)).toContain('Lanzar maíz');
    const stats = computeStats([], Guest.Muleteer);
    expect(mouthAt(w, AFAR.x, AFAR.y, -1, Crop.Corn, stats)).toBe('afar');
    expect(mouthAt(w, AFAR.x, AFAR.y, 3, Crop.Corn, stats)).toBeNull();
    expect(mouthAt(w, AFAR.x, AFAR.y, -1, Crop.Corn, computeStats([]))).toBeNull();
    expect(mouthAt(w, MOUTH.x, MOUTH.y, 3, Crop.Corn, computeStats([]))).toBe('near');
    // Far from it, having nothing to give is not worth a word.
    w.stock.fill(0);
    expect(mouthAt(w, AFAR.x, AFAR.y, -1, Crop.Corn, stats)).toBeNull();
  });

  it('con un nido al lado, la pista es la del nido', () => {
    const { w, hints, deliver } = sit(Guest.Muleteer, AFAR);
    w.spawnEnemy(EnemyKind.Nest, AFAR.x - 20, AFAR.y, true);
    deliver(6);
    expect(hints.at(-1)).not.toBe('');
    expect(hints.at(-1)).not.toContain('Lanzar');
    // At its mouth, food comes before anything else.
    Object.assign(w.players.get(0)!.mover, { x: MOUTH.x, y: MOUTH.y });
    deliver(12);
    expect(hints.at(-1)).toContain('Dar maíz');
  });

  it('a su lado no se marca ninguna parcela, aunque la haya', () => {
    const { drawn, deliver } = sit(Guest.Usual, MOUTH);
    deliver(2);
    expect(drawn.at(-1)!.hintPlot).toBe(-1);
    const there = sit(Guest.Usual, PLOTS[0]);
    expect(there.drawn.at(-1)!.hintPlot).toBe(0);
  });

  it('con la bestia llena, la pista dice que no quiere más', () => {
    const { w, hints, deliver } = sit(Guest.Muleteer, MOUTH);
    w.food = BEAST.foodMax;
    deliver(6);
    expect(hints.at(-1)).toBe('La bestia está llena');
  });
});

describe('cantar', () => {
  it('se oye con cada verso, y se corta en cuanto anda', () => {
    const { controls, deliver, shown, w } = sit(Guest.Singer, PLOTS[1]);
    w.players.get(1)!.guest = Guest.Usual;
    Object.assign(w.plots[1], { stage: Stage.Growing, t: 0 });
    deliver(SONG.after + 10);
    expect(shown).toContain(SING);
    const verses = () => heard.filter(({ cue }) => cue === 'song');
    expect(verses()).toHaveLength(1);
    deliver(SONG.verse);
    expect(verses()).toHaveLength(2);
    expect(hushed).toEqual([]);
    controls.mx = 1;
    deliver(12);
    expect(hushed).toEqual([verses()[0].maker]);
  });

  it('en otra partida nadie calla lo que se cantaba en la de antes', () => {
    const news = new DeedNews();
    const tell = (deed: Deed, start: number): number[] => {
      const silent: number[] = [];
      const p = { id: 1, aim: 0, deed, deedAge: 100 - start, deedCrop: 0 };
      const s = { tick: 100, players: [p] };
      const f = createFrame({ a: s, b: s, t: 1 } as unknown as FrameData, [], 0);
      news.tell(
        f,
        () => {},
        (maker) => void silent.push(maker),
      );
      return silent;
    };
    tell(Deed.None, 10);
    tell(Deed.Sing, 20);
    expect(tell(Deed.None, 30)).toHaveLength(1);
    tell(Deed.Sing, 40);
    news.forget();
    expect(tell(Deed.None, 50)).toEqual([]);
  });

  const clips = packedClips(new TextureSource({ width: 2048, height: 2048 }));
  function floor(calm = false) {
    const layers = new Layers(),
      lights: number[] = [];
    const scene = {
      assets: { sprite: (name: string) => clips.get(name)?.layers.body?.[0]?.texture },
      layers,
      lights: { add: (_x: number, _y: number, _light: unknown, _size: number, part: number) => void lights.push(part) },
      calm,
      time: 10,
    } as unknown as Scene;
    const songs = new Songs(scene);
    const player = { id: 1, x: 30, y: -20, deed: Deed.Sing, deedAge: 20, deedCrop: 0, downed: false, moving: false };
    const s = { tick: 100, players: [player] };
    const f = createFrame({ a: s, b: s, t: 1 } as unknown as FrameData, [], 0);
    /** After those seconds, the notes that are seen. */
    const see = (seconds: number): Sprite[] => {
      for (let n = 0; n < Math.round(seconds * 60); n++) {
        scene.time += 1 / 60;
        lights.length = 0;
        songs.draw(f);
      }
      return (layers.emit.children as Sprite[]).filter(({ visible }) => visible);
    };
    return { see, player, lights, s };
  }

  it('sus notas quedan en el suelo hasta donde se oye, y se van cuando calla', () => {
    const { see, player, lights, s } = floor();
    const notes = see(ROUND.fades * 2);
    expect(notes).toHaveLength(ROUND.count);
    for (const { x, y } of notes)
      expect(Math.abs(Math.hypot(x - 30, y + 20) - SONG.radius)).toBeLessThanOrEqual(ROUND.sway.reach + 1);
    expect(lights).toHaveLength(1);
    // Softer than any warning.
    expect(Math.max(...notes.map(({ alpha }) => alpha))).toBeCloseTo(ROUND.alpha);
    Object.assign(player, { moving: true, x: 90 });
    // They stay where the song was.
    expect(Math.min(...see(ROUND.fades / 2).map(({ x }) => x))).toBeLessThan(30);
    expect(see(ROUND.fades)).toEqual([]);
    expect(lights).toEqual([]);
    Object.assign(player, { moving: false });
    see(1);
    s.players = [];
    see(ROUND.fades * 1.5);
    expect(see(0.1)).toEqual([]);
  });

  it.each([{ deed: Deed.Plant }, { downed: true }, { absent: true }])('no las hay de quien está con %o', (is) => {
    const { see, player } = floor();
    Object.assign(player, is);
    expect(see(ROUND.fades)).toEqual([]);
  });

  it('para quien no quiere movimiento, están quietas', () => {
    const { see } = floor(true);
    const places = (notes: Sprite[]) => notes.map(({ x, y }) => [x, y]);
    const before = places(see(1));
    expect(places(see(1))).toEqual(before);
  });
});

it('el suceso de lanzar tiene su ficha', () => {
  expect(cardOf({ type: Ev.Toss, x: 0, y: 0, a: 0, target: 1 })).toBe(TOSS);
});

describe('elegir con quién se va', () => {
  const up = { ...RUINS, works: { [Building.Inn]: { level: 1, given: [], relic: false } } };

  it('solo donde la posada está en pie, y no en un viaje que ya empezó', () => {
    expect(guestsToChoose({ village: RUINS, resumes: false })).toEqual([]);
    expect(guestsToChoose({ village: up, resumes: false })).toEqual([Guest.Usual, Guest.Singer, Guest.Muleteer]);
    expect(guestsToChoose({ village: up, resumes: true })).toEqual([]);
  });

  function room(...guests: GuestId[]) {
    const difficulty = new Fake('fieldset'),
      boxes: Fake[] = [];
    Object.assign(difficulty, { before: (box: Fake) => void boxes.push(box) });
    vi.stubGlobal('document', { createElement: (tag: string) => new Fake(tag), querySelector: () => difficulty });
    const asked: GuestId[] = [];
    const choice = new GuestChoice({ stamps: () => [] }, (guest) => void asked.push(guest));
    onTestFinished(() => void vi.useRealTimers());
    vi.useFakeTimers();
    const [box] = boxes;
    const run = (): RunState =>
      ({ village: up, resumes: false, players: guests.map((guest, id) => ({ id, guest })) }) as unknown as RunState;
    const roster = ['Ana', 'Bea', 'Ciro'].map((name, id) => ({ id, name, online: true }));
    const show = (me = 0, isOpen = true): void => choice.show(run(), me, roster, isOpen);
    const all = (tag: string): Fake[] => box.children.flatMap((one) => one.children).filter((one) => one.tag === tag);
    return { box, show, all, asked, guests };
  }

  it('cada quien ve lo suyo marcado, y el nombre de los demás con quien van, aunque sea el mismo', () => {
    const { show, all, guests } = room(Guest.Singer, Guest.Singer, Guest.Muleteer);
    show();
    const checked = (): boolean[] => all('input').map((one) => (one as unknown as HTMLInputElement).checked);
    expect(checked()).toEqual([false, true, false]);
    expect(all('i').map(({ textContent }) => textContent)).toEqual(['', 'Bea', 'Ciro']);
    guests[1] = Guest.Usual;
    show();
    expect(all('i').map(({ textContent }) => textContent)).toEqual(['Bea', '', 'Ciro']);
    // What the server says is what counts.
    guests[0] = Guest.Muleteer;
    show();
    expect(checked()).toEqual([false, false, true]);
  });

  it('elegir se pide, y hasta que el servidor no lo dice sigue marcado el de antes', () => {
    const { show, all, asked, guests } = room(Guest.Usual);
    show();
    const radios = all('input') as unknown as (Fake & HTMLInputElement)[];
    radios[2].checked = true;
    radios[2].listeners.get('change')!();
    expect(asked).toEqual([Guest.Muleteer]);
    expect(radios.map(({ checked }) => checked)).toEqual([true, false, false]);
    guests[0] = Guest.Muleteer;
    show();
    expect(radios.map(({ checked }) => checked)).toEqual([false, false, true]);
  });

  it('quien vuelve a entrar en la misma pestaña pide a quien llevaba, si aún se puede elegir', () => {
    const kept = new Map<string, string>();
    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, text: string) => void kept.set(key, text),
    });
    const first = room(Guest.Usual);
    first.show();
    expect(first.asked, 'nobody chosen yet').toEqual([]);
    const pick = (of: typeof first, guest: GuestId): void => {
      const radios = of.all('input') as unknown as (Fake & HTMLInputElement)[];
      radios[guest].listeners.get('change')!();
    };
    pick(first, Guest.Muleteer);

    const later = room(Guest.Usual);
    later.show(0, false);
    expect(later.asked, 'the journey has begun').toEqual([]);
    later.show();
    expect(later.asked).toEqual([Guest.Muleteer]);
    // Whoever already goes as somebody is who the server says.
    const other = room(Guest.Singer);
    other.show();
    expect(other.asked).toEqual([]);
    // And going as always again is a choice too.
    pick(other, Guest.Usual);
    const last = room(Guest.Usual);
    last.show();
    expect(last.asked).toEqual([]);
  });

  it('no está donde no hay a quién llevar, ni para quien aún no tiene sitio', () => {
    const { box, show } = room(Guest.Usual);
    const isHidden = (): unknown => (box as unknown as HTMLElement).hidden;
    show(-1);
    expect(isHidden()).toBe(true);
    show();
    expect(isHidden()).toBe(false);
    expect(box.children.some(({ tag }) => tag === 'label')).toBe(true);
  });

  it('mira otra vez hasta que han llegado los dibujos, y cada quien se ve de su color', () => {
    const { show, all } = room(Guest.Usual);
    show();
    const { painted } = all('canvas')[0];
    expect(painted).toHaveLength(1);
    show();
    expect(painted, 'nothing has changed').toHaveLength(1);
    vi.advanceTimersByTime(1000);
    expect(painted.length).toBeGreaterThan(1);
    const before = painted.length;
    show(1);
    expect(painted).toHaveLength(before + 1);
  });

  it('dice lo que da y lo que quita cada uno, y en una línea, lo del elegido', () => {
    const { box, show, all } = room(Guest.Muleteer);
    show();
    const said = all('small').map(({ textContent }) => textContent);
    expect(said.filter((one) => one.startsWith('+'))).toHaveLength(2);
    expect(said.filter((one) => one.startsWith('−'))).toHaveLength(2);
    expect(box.children.at(-1)!.textContent).toBe(`+ ${TOLD[Guest.Muleteer].gives} − ${TOLD[Guest.Muleteer].takes}`);
  });

  it('se pinta a quien lo lleva, con su color, en cuanto llegan los dibujos', () => {
    const painted = (drawings: readonly string[]): number[][] => {
      const seen: number[][] = [];
      const canvas = {
        width: 36,
        height: 36,
        getContext: () => ({
          clearRect() {},
          createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
          putImageData: ({ data }: { data: Uint8ClampedArray }) => {
            for (let i = 0; i < data.length; i += 4)
              if (data[i + 3] > 0) seen.push(Array.from(data.subarray(i, i + 3)));
          },
        }),
      } as unknown as HTMLCanvasElement;
      const stamps = (clip: string, layer?: string) =>
        drawings.includes(clip) && layer !== 'legs'
          ? [{ left: 0, top: 0, picture: { width: 1, height: 1, data: new Uint8ClampedArray([200, 200, 200, 255]) } }]
          : [];
      seen.push([Number(paintGuest(canvas, { stamps }, Guest.Singer, '#ff0000'))]);
      return seen;
    };
    // The one of the team goes over the body, which here is the same pixel.
    expect(painted(['player.restFront', 'guest.guitarFront', 'guest.bandFront'])).toEqual([[200, 0, 0], [1]]);
    expect(painted(['player.restFront']).at(-1)).toEqual([0]);
  });
});
