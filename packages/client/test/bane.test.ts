import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Boss,
  ENEMIES,
  EMBER,
  FIRST_REIGN,
  HUNGER,
  LAST_REIGN,
  Leg,
  Phase,
  World,
  decodeSnapshot,
  encodeSnapshot,
  type BossKind,
  type Snapshot,
} from '@ce/shared';
import './all-cards.ts';
import { BANES } from '../src/entities/banes.ts';
import { Loss } from '../src/growth/bane.ts';
import { growAll } from '../src/growth/living.ts';
import { Reign, placeOf } from '../src/reign.ts';
import { Fake } from './fake.ts';
import { Pixels } from './interface.ts';

vi.mock('../src/sound/audio.ts', () => ({ play() {} }));

const FRAME = 1 / 60;

describe('lo que quita un golpe', () => {
  /** How many times it starts to be seen, and for how long it is, with that many pixels lost that often. */
  const fight = (each: number, every: number, seconds: number): { lit: number; part: number } => {
    const loss = new Loss();
    let left = 220,
      lit = 0,
      frames = 0;
    for (let i = 0; i < seconds / FRAME; i++) {
      if (i % Math.round(every / FRAME) === 0 && left > each) {
        const before = loss.seen;
        loss.strike(left, left - each);
        left -= each;
        if (loss.seen && !before) lit++;
      }
      loss.step(FRAME, left);
      if (loss.seen) frames++;
    }
    return { lit, part: frames / (seconds / FRAME) };
  };

  it('se ve un momento y se acorta hacia lo que queda', () => {
    const loss = new Loss();
    loss.strike(200, 160);
    expect(loss.seen).toBe(true);
    const seen: number[] = [];
    for (let i = 0; i < 60; i++) {
      loss.step(FRAME, 160);
      if (loss.seen) seen.push(loss.upTo);
    }
    expect(seen[0]).toBe(200);
    expect(seen.every((at, i) => i === 0 || at <= seen[i - 1])).toBe(true);
    expect(seen.length * FRAME).toBeGreaterThan(0.3);
    expect(seen.length * FRAME).toBeLessThan(0.8);
  });

  it('con golpes pequeños y seguidos ni se queda encendido ni parpadea', () => {
    for (const every of [0.05, 0.1, 0.25, 0.5]) expect(fight(1, every, 8).lit).toBe(0);
    expect(fight(3, 0.2, 8).lit).toBe(0);
  });

  it('con golpes grandes y seguidos se apaga entre uno y otro', () => {
    const { lit, part } = fight(12, 1, 10);
    expect(lit).toBe(10);
    expect(part).toBeLessThan(0.6);
  });
});

it('las marcas son las de los pasos en los que cambia cada jefe', () => {
  const steps: Record<BossKind, readonly number[]> = {
    [Boss.NestQueen]: FIRST_REIGN.steps.map(([part]) => part),
    [Boss.LastQueen]: LAST_REIGN.steps.map(([part]) => part),
    [Boss.EmberColossus]: EMBER.steps,
    [Boss.WhiteHunger]: HUNGER.steps,
  };
  for (const [kind, parts] of Object.entries(steps)) {
    const { marks } = BANES[Number(kind) as BossKind];
    expect(marks).toHaveLength(2);
    expect(parts).toEqual(expect.arrayContaining([...marks]));
  }
});

describe('dónde va', () => {
  it('en el centro de la pantalla si cabe, y si no, más corta y entre las dos esquinas', () => {
    const wide = placeOf({ from: 240, to: 1620, width: 1920, px: 2 });
    expect(wide).toEqual({ middle: 960, long: 220 });
    const tight = placeOf({ from: 184, to: 400, width: 640, px: 1.5 })!;
    expect(tight.middle).toBe(292);
    expect(tight.long).toBeLessThan(120);
    // With its two ends, it touches neither.
    expect((tight.long + 22) * 1.5).toBeLessThan(216);
    expect(placeOf({ from: 150, to: 160, width: 390, px: 1.2 })).toBeNull();
  });
});

describe('la vida de quien hay que tumbar', () => {
  const page = new Map<string, Fake>();
  let calm = false;
  beforeEach(() => {
    vi.useFakeTimers();
    page.clear();
    calm = false;
    const at = (sel: string): Fake => page.get(sel) ?? page.set(sel, new Fake()).get(sel)!;
    Object.assign(at('#beast'), { getBoundingClientRect: () => ({ right: 240, width: 224 }) });
    Object.assign(at('#trip'), { getBoundingClientRect: () => ({ left: 980 }) });
    vi.stubGlobal('document', { querySelector: at, createElement: (tag: string) => new Fake(tag), body: at('body') });
    vi.stubGlobal('ImageData', Pixels);
    vi.stubGlobal('matchMedia', () => ({ matches: calm }));
    vi.stubGlobal('innerWidth', 1280);
    vi.stubGlobal('innerHeight', 720);
  });
  afterEach(() => {
    growAll(9);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function table() {
    const box = new Fake();
    const reign = new Reign(box as unknown as HTMLElement, () => {});
    const w = new World(1);
    w.addPlayer(0);
    w.start();
    w.enemies = [];
    Object.assign(w, { leg: Leg.LastNight, night: true });
    const see = (word = '', change: Partial<Snapshot> = {}): void =>
      reign.see({ ...decodeSnapshot(encodeSnapshot(w)), ...change }, word);
    /** Frame by frame. */
    const pass = (seconds: number, word = ''): void => {
      for (let i = 0; i < seconds * 30; i++) {
        vi.advanceTimersByTime(1000 / 30);
        w.tick++;
        see(word);
      }
    };
    const isOut = (): boolean => box.classList.contains('on');
    const name = (): string => box.children.at(-1)?.textContent ?? '';
    return { box, reign, w, see, pass, isOut, name };
  }

  it('sale cuando las letras grandes se han ido, con su nombre', () => {
    const { w, pass, isOut, name, reign, box } = table();
    pass(1);
    expect(isOut()).toBe(false);
    const queen = w.spawnEnemy(Boss.NestQueen, 0, 0)!;
    pass(4, 'Reina del nido');
    expect(isOut()).toBe(false);
    expect(reign.id).toBe(queen.id);
    pass(0.3);
    expect(isOut()).toBe(false);
    pass(0.3);
    expect(isOut()).toBe(true);
    expect(name()).toBe('Reina del nido');
    expect(reign.low).toBeGreaterThan(40);
    expect(box.classList.contains('named')).toBe(true);
    pass(4);
    expect(box.classList.contains('named')).toBe(false);
  });

  it('a cada marca se abre su nudo y vuelve a decir quién es', () => {
    const { w, pass, box } = table();
    const boss = w.spawnEnemy(Boss.EmberColossus, 0, 0)!;
    pass(5);
    const knots = (): boolean[] =>
      box.children[0].children.filter(({ tag }) => tag === 'b').map(({ classList }) => classList.contains('open'));
    expect(knots()).toEqual([false, false]);
    boss.hp = boss.maxHp * 0.82;
    pass(0.1);
    expect(knots()).toEqual([false, false]);
    expect(box.classList.contains('named')).toBe(false);
    boss.hp = boss.maxHp * 0.79;
    pass(0.1);
    expect(knots()).toEqual([true, false]);
    expect(box.classList.contains('named')).toBe(true);
  });

  it('si no cabe no es de nadie, y quien la tiene sobre la cabeza la conserva; al girar el teléfono, sale', () => {
    const { w, pass, reign, isOut } = table();
    const put = (width: number, left: number): void => {
      vi.stubGlobal('innerWidth', width);
      Object.assign(page.get('#trip')!, { getBoundingClientRect: () => ({ left }) });
    };
    put(390, 250);
    const boss = w.spawnEnemy(Boss.EmberColossus, 0, 0)!;
    pass(1);
    expect([isOut(), reign.id, reign.low]).toEqual([false, -1, 0]);
    put(844, 620);
    pass(0.1);
    expect([isOut(), reign.id]).toEqual([true, boss.id]);
  });

  it('con los botones del dedo deja sitio al de la pausa', () => {
    const { w, box, pass, isOut } = table();
    vi.stubGlobal('innerWidth', 844);
    Object.assign(page.get('#trip')!, { getBoundingClientRect: () => ({ left: 630 }) });
    const pause = (document as unknown as { querySelector: (sel: string) => Fake }).querySelector(
      '#touch [data-key=Escape]',
    );
    Object.assign(pause, { getBoundingClientRect: () => ({ left: 580, width: 48 }) });
    w.spawnEnemy(Boss.EmberColossus, 0, 0);
    pass(1);
    const alone = Number.parseFloat(String(box.style.left));
    page.get('body')!.classList.add('touch');
    pass(0.1);
    expect([isOut(), alone, Number.parseFloat(String(box.style.left))]).toEqual([true, 435, 410]);
  });

  it('al caer florece, y se va en cuanto hay algo que decir', () => {
    const { w, pass, box, isOut, reign } = table();
    w.spawnEnemy(Boss.NestQueen, 0, 0);
    pass(2);
    const flowers = (): number => box.children[0].children.filter(({ tag }) => tag === 'em').length;
    expect(flowers()).toBe(0);
    w.enemies = [];
    pass(0.2);
    expect(flowers()).toBe(5);
    expect(isOut()).toBe(true);
    // The camera no longer leaves it room.
    expect(reign.low).toBe(0);
    pass(0.1, '¡Amanece!');
    expect(isOut()).toBe(false);
  });

  it('sin nada que decir, las flores duran un par de segundos', () => {
    const { w, pass, isOut } = table();
    w.spawnEnemy(Boss.NestQueen, 0, 0);
    pass(2);
    w.enemies = [];
    pass(1.5);
    expect(isOut()).toBe(true);
    pass(0.6);
    expect(isOut()).toBe(false);
  });

  it('no florece por quien se pierde de vista: otra partida, un corte o una derrota', () => {
    const left = (how: (one: ReturnType<typeof table>) => void): { out: boolean; flowers: number } => {
      const one = table();
      one.w.spawnEnemy(Boss.NestQueen, 0, 0);
      one.pass(2);
      const root = one.box.children[0];
      one.w.enemies = [];
      how(one);
      return { out: one.isOut(), flowers: root.children.filter(({ tag }) => tag === 'em').length };
    };
    const quiet = { out: false, flowers: 0 };
    expect(left(({ reign }) => reign.begin())).toEqual(quiet);
    expect(left(({ see }) => see('', { phase: Phase.Lost }))).toEqual(quiet);
    expect(
      left(({ w, see }) => {
        w.tick += 300;
        see();
      }),
    ).toEqual(quiet);
  });

  it('con dos es la del primero, y cuando cae ese, la del otro', () => {
    const { w, pass, reign, name } = table();
    const first = w.spawnEnemy(Boss.EmberColossus, 0, 0)!,
      second = w.spawnEnemy(Boss.WhiteHunger, 60, 0)!;
    pass(2);
    expect(reign.id).toBe(first.id);
    expect(name()).toBe('El Rescoldo');
    w.enemies = [second];
    pass(2);
    expect(reign.id).toBe(second.id);
    expect(name()).toBe('El Hambre Blanca');
  });

  it('enseña lo que la Reina va a recuperar mientras se rehace', () => {
    const { w, pass, box } = table();
    const queen = w.spawnEnemy(Boss.NestQueen, 0, 0)!;
    queen.hp = queen.maxHp * 0.5;
    pass(2);
    const wide = (): number => {
      const [, right, left] = /inset\(0 ([\d.]+)% 0 ?([\d.]*)/.exec(
        String(box.children[0].children.find(({ tag }) => tag === 'q')!.style.clipPath),
      )!;
      return 100 - Number(right) - Number(left || 0);
    };
    expect(wide()).toBe(0);
    queen.state = 'mend';
    queen.age = ENEMIES[Boss.NestQueen].states.mend.ticks!;
    pass(0.1);
    expect(wide()).toBeCloseTo(FIRST_REIGN.mends!.part * 100 * (220 / 242), 0);
  });

  it('con menos movimiento sale entera y no enseña el trozo que se pierde', () => {
    calm = true;
    const { w, pass, box } = table();
    const boss = w.spawnEnemy(Boss.EmberColossus, 0, 0)!;
    pass(1);
    boss.hp = boss.maxHp * 0.85;
    pass(0.1);
    const lost = box.children[0].children.find(({ tag }) => tag === 'u')!;
    expect(lost.style.clipPath).toBe('inset(0 100% 0 0)');
  });
});
