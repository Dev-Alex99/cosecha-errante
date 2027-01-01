import { TextureSource, type Sprite } from 'pixi.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BEAST,
  Btn,
  Crop,
  Deed,
  EnemyKind,
  Ev,
  Guest,
  MOUTH,
  PLAYER,
  PLOTS,
  Phase,
  SONG,
  Stage,
  USUAL_SEEDS,
  computeStats,
  runState,
  type CropKind,
  type GuestId,
  type Player,
  type World,
} from '@ce/shared';
import { DeedNews } from '../src/deeds.ts';
import { cardOf } from '../src/entities/events.ts';
import { CROP_CARDS } from '../src/entities/index.ts';
import { ROUND, SING } from '../src/entities/song.ts';
import { TILL_BITE, TOSS } from '../src/entities/toss.ts';
import { hintText, mouthAt } from '../src/hint.ts';
import type { Fx } from '../src/render/fx.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import { createFrame, type FrameData } from '../src/render/moment.ts';
import { Songs } from '../src/render/songs.ts';
import { packedClips } from './packed.ts';
import { DELAY, ROUND as WAITS, farAway, press } from './far-away.ts';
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

describe('comer del almacén', () => {
  it('suena en el acto y una sola vez, y el del otro, cuando llega', () => {
    const { w, host, controls, deliver } = sit(Guest.Glutton, AFAR);
    for (const p of w.players.values()) p.hp = 40;
    deliver(6);
    controls.buttons = Btn.Interact;
    deliver(1);
    expect(cues().filter((cue) => cue === 'munch')).toHaveLength(1);
    controls.buttons = 0;
    deliver(20);
    expect(cues().filter((cue) => cue === 'munch')).toHaveLength(1);
    host.input(1, { seq: 1, mx: 0, my: 0, ax: 0, ay: 0, buttons: Btn.Interact, crop: 0 });
    deliver(20);
    expect(cues().filter((cue) => cue === 'munch')).toHaveLength(2);
    expect(w.stock[Crop.Corn]).toBe(3);
  });

  /** One player far from the server, away from every plot, who goes as that one and has this in the store. */
  const away = (guest: GuestId, change: Partial<Player>, stock = 5, prepare: (w: World) => void = () => {}) => {
    const far = farAway();
    const { world, body, game, pass } = far;
    Object.assign(world, { enemies: [], food: 40, stock: world.stock.map(() => stock) });
    Object.assign(body, { guest, ...change });
    Object.assign(body.mover, AFAR);
    prepare(world);
    game.updateRun(runState(world, 0));
    pass(WAITS);
    heard.length = far.undone.length = far.drawn.length = 0;
    /** Twice before the server says anything of the first one. */
    const twice = (crop: CropKind): number => {
      far.hands.crop = crop;
      press(far, Btn.Interact);
      pass(PLAYER.interactCooldown + 1);
      press(far, Btn.Interact);
      const { length } = cues().filter((cue) => cue === 'munch');
      pass(WAITS);
      expect([cues().filter((cue) => cue === 'munch').length, far.undone]).toEqual([length, []]);
      return length;
    };
    return { ...far, twice };
  };

  it('cuenta con lo que ya ha comido aunque el servidor no haya contestado', () => {
    expect(away(Guest.Glutton, { hp: 30 }).twice(Crop.Corn)).toBe(2);
    // Whole with the first one, guarded, or with nothing left.
    expect(away(Guest.Glutton, { hp: PLAYER.hp - 5 }).twice(Crop.Corn)).toBe(1);
    expect(away(Guest.Glutton, { hp: 30 }).twice(Crop.Pumpkin)).toBe(1);
    expect(away(Guest.Glutton, { hp: 30 }, 1).twice(Crop.Corn)).toBe(1);
    expect(away(Guest.Usual, { hp: 30 }).twice(Crop.Corn)).toBe(0);
  });

  it('lo que acaba de disparar no cuenta como comido', () => {
    const far = away(Guest.Glutton, { hp: PLAYER.hp - 5 });
    Object.assign(far.hands, { crop: Crop.Corn, ax: 1, ay: 0 });
    press(far, Btn.Fire);
    expect(far.twice(Crop.Corn)).toBe(1);
  });

  it('lo que ya ha regado llorando no lo riega otra vez, y lo que queda seco, sí', () => {
    const beside = (...dry: number[]) =>
      away(Guest.Glutton, {}, 5, (w) => {
        w.seeds = [Crop.Corn, Crop.Chili, Crop.Onion];
        for (const plot of w.plots) Object.assign(plot, { stage: Stage.Growing, t: 0, crop: Crop.Corn });
        for (const i of dry) w.plots[i].stage = Stage.Dry;
        Object.assign(w.players.get(0)!.mover, { x: PLOTS[1].x - 4, y: PLOTS[1].y + 30 });
      });
    expect(beside(0, 1).twice(Crop.Onion)).toBe(1);
    expect(beside(0, 1, 2).twice(Crop.Onion)).toBe(2);
  });

  it('lo dice la tecla solo a quien puede comer, y mientras le haga algo', () => {
    const says = (guest: GuestId, hp: number, crop: CropKind = Crop.Corn): string =>
      hintText({
        s: { phase: Phase.Playing, night: false, enemies: new Map() },
        farm: { plots: [], stock: [2, 2, 2, 2] },
        me: { ...AFAR, hp, run: 0, guarded: false, downed: false },
        plot: -1,
        mouth: null,
        door: null,
        crop,
        seeds: USUAL_SEEDS,
        stats: computeStats([], guest),
        shell: { barn: 12 },
      } as unknown as Parameters<typeof hintText>[0]);
    expect(says(Guest.Glutton, 40)).toBe(`E · ${CROP_CARDS[Crop.Corn].eaten.says}`);
    expect(says(Guest.Glutton, PLAYER.hp, Crop.Pumpkin)).toContain(CROP_CARDS[Crop.Pumpkin].eaten.says);
    expect([says(Guest.Glutton, PLAYER.hp), says(Guest.Usual, 40)]).toEqual(['', '']);
  });

  it('con el chile corre desde que pulsa, y el servidor está de acuerdo', () => {
    const { hands, pass, quiet, drawn, body, twice } = away(Guest.Glutton, {});
    const walks = (mx: number): number => {
      Object.assign(hands, { mx, buttons: 0 });
      const { x } = drawn.at(-1) ?? AFAR;
      pass(4);
      return Math.abs(drawn.at(-1)!.x - x);
    };
    const before = walks(127);
    Object.assign(hands, { mx: 0 });
    pass(WAITS);
    expect(twice(Crop.Chili)).toBe(1);
    Object.assign(body.mover, { run: 0 });
    pass(WAITS);
    // Nothing comes from the server meanwhile, and they run all the same.
    quiet(WAITS);
    pass(DELAY + 1);
    Object.assign(hands, { buttons: Btn.Interact, crop: Crop.Chili });
    pass(1);
    expect(walks(-127)).toBeGreaterThan(before * 1.2);
    // It stays like that while the answer comes, and it never goes back.
    const steps = drawn.length;
    pass(WAITS);
    const ways = drawn.slice(steps).map(({ x }, i, all) => (all[i - 1]?.x ?? x) - x);
    expect(Math.min(...ways.slice(1))).toBeGreaterThan((before / 4) * 1.1);
  });
});

it('a quién sigue lo que despierta lo sabe quien dibuja y quien avisa en cuanto llega lo de la posada', () => {
  const { view, deliver, drawn } = sit(Guest.Goatherd, AFAR);
  deliver(2);
  expect(drawn.at(-1)!.leads).toBeNull();
  const leads = (): null => null;
  Object.assign(view, { herd: { leads } });
  deliver(2);
  expect(drawn.at(-1)!.leads).toBe(leads);
});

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
