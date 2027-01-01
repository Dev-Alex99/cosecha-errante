import { describe, expect, it, vi } from 'vitest';
import { Boss, ENEMIES, FIRST_REIGN, Phase } from '@ce/shared';
import './all-cards.ts';
import { BANES } from '../src/entities/banes.ts';
import { growAll } from '../src/growth/living.ts';
import type { Fake } from './fake.ts';
import { hasNone, seen, stage } from './reign-table.ts';

vi.mock('../src/sound/audio.ts', () => ({ play() {} }));

describe('la vida de quien hay que tumbar', () => {
  const { page, table, calm } = stage();

  it('sale cuando las letras grandes se han ido, con su nombre', () => {
    const { w, pass, isOut, name, reign, box } = table();
    pass(1);
    expect(isOut()).toBe(false);
    const queen = w.spawnEnemy(Boss.NestQueen, 0, 0)!;
    pass(4, 'Reina del nido');
    expect(isOut()).toBe(false);
    // Until then the bar over its head says how much it has.
    expect(reign.id).toBe(-1);
    pass(0.3);
    expect([isOut(), reign.id]).toEqual([false, -1]);
    pass(0.3);
    expect([isOut(), reign.id]).toEqual([true, queen.id]);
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
    reign.fit();
    pass(0.1);
    expect([isOut(), reign.id]).toEqual([true, boss.id]);
  });

  it('con los botones del dedo deja sitio al de la pausa', () => {
    const { w, box, pass, isOut, reign } = table();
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
    reign.fit();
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
    calm();
    const { w, pass, box } = table();
    const boss = w.spawnEnemy(Boss.EmberColossus, 0, 0)!;
    pass(1);
    boss.hp = boss.maxHp * 0.85;
    pass(0.1);
    const lost = box.children[0].children.find(({ tag }) => tag === 'u')!;
    expect(lost.style.clipPath).toBe('inset(0 100% 0 0)');
  });

  it('se acorta con cada golpe, y lo que ha quitado uno grande se ve un momento', () => {
    const { w, pass, box } = table();
    const boss = w.spawnEnemy(Boss.EmberColossus, 0, 0)!;
    pass(1);
    expect(seen(box, 'i')).toEqual([-11, 231]);
    expect(hasNone(seen(box, 'u'))).toBe(true);
    boss.hp = boss.maxHp * 0.5;
    pass(0.05);
    // A snapshot rounds it up.
    expect(seen(box, 'i')).toEqual([-11, 111]);
    expect(seen(box, 'u')).toEqual([111, 231]);
    pass(0.04);
    expect(seen(box, 'u')).toEqual([111, 231]);
    pass(0.3);
    expect(seen(box, 'u')[1]).toBeLessThan(200);
    pass(1);
    expect(hasNone(seen(box, 'u'))).toBe(true);
    // And as much from there.
    boss.hp = boss.maxHp * 0.4;
    pass(0.05);
    expect(seen(box, 'u')).toEqual([88, 111]);
  });

  it('dice cuánto queda a quien no ve la pantalla', () => {
    const { w, pass, box } = table();
    const boss = w.spawnEnemy(Boss.EmberColossus, 0, 0)!;
    pass(1);
    expect(box.attributes.get('aria-label')).toBe('Vida del Rescoldo');
    expect(box.attributes.get('aria-valuenow')).toBe('100');
    boss.hp = boss.maxHp * 0.2;
    pass(0.1);
    expect(box.attributes.get('aria-valuenow')).toBe('20');
  });

  it('a quien llega con la pelea empezada le enseña abiertos los nudos que ya pasaron, cada uno en su sitio', () => {
    const { w, pass, box } = table();
    const { marks } = BANES[Boss.EmberColossus];
    const boss = w.spawnEnemy(Boss.EmberColossus, 0, 0)!;
    boss.hp = boss.maxHp * ((marks[0] + marks[1]) / 2);
    pass(0.5);
    const knots = box.children[0].children.filter(({ tag }) => tag === 'b');
    expect(knots.map(({ classList }) => classList.contains('open'))).toEqual(
      marks.map((at) => boss.hp <= boss.maxHp * at),
    );
    expect(knots.map(({ style }) => style.left)).toEqual(marks.map((at) => `calc(${5 + at * 220} * var(--px))`));
  });

  it('avisa en cuanto su nombre sale o se va, porque en una ventana baja las hojas le dejan sitio', () => {
    const { w, pass, see, moves, box } = table();
    w.spawnEnemy(Boss.NestQueen, 0, 0);
    pass(1);
    const isNamed = (): boolean => box.classList.contains('named');
    expect(isNamed()).toBe(true);
    moves.mockClear();
    see();
    expect(moves).not.toHaveBeenCalled();
    for (let i = 0; isNamed() && i < 600; i++) pass(1 / 30);
    expect([isNamed(), moves.mock.calls.length]).toEqual([false, 1]);
  });

  it('sin letras grandes también espera un poco, y baja lo que mide su raíz en esa pantalla', () => {
    const { w, pass, reign, isOut, box } = table();
    pass(1);
    w.spawnEnemy(Boss.NestQueen, 0, 0);
    pass(0.3);
    expect(isOut()).toBe(false);
    pass(0.3);
    expect([isOut(), reign.low]).toEqual([true, 60]);
    Object.assign(page.get('#beast')!, { getBoundingClientRect: () => ({ right: 130, width: 112 }) });
    vi.stubGlobal('innerHeight', 360);
    reign.fit();
    Object.assign(box, { getBoundingClientRect: () => ({ bottom: 28 }) });
    pass(0.1);
    expect(reign.low).toBe(32);
  });

  it('si cambia la ventana se hace otra vez, sin volver a decir quién es', () => {
    const { w, pass, box, reign } = table();
    w.spawnEnemy(Boss.NestQueen, 0, 0);
    pass(5);
    const [root] = box.children;
    pass(0.1);
    expect(box.children[0]).toBe(root);
    reign.fit();
    pass(0.1);
    expect(box.children[0]).not.toBe(root);
    expect(box.classList.contains('named')).toBe(false);
  });

  it('un botón de pausa que no se ve no le quita sitio', () => {
    const { w, box, pass } = table();
    vi.stubGlobal('innerWidth', 844);
    Object.assign(page.get('#trip')!, { getBoundingClientRect: () => ({ left: 630 }) });
    const { querySelector } = document as unknown as { querySelector: (sel: string) => Fake };
    Object.assign(querySelector('#touch [data-key=Escape]'), { getBoundingClientRect: () => ({ left: 0, width: 0 }) });
    page.get('body')!.classList.add('touch');
    w.spawnEnemy(Boss.EmberColossus, 0, 0);
    pass(1);
    expect(Number.parseFloat(String(box.style.left))).toBe(435);
  });

  it('también florece si con ella se gana, y se retira por arriba; lo que vuelve después es otra', () => {
    const { w, pass, see, box, isOut } = table();
    w.spawnEnemy(Boss.LastQueen, 0, 0);
    pass(1);
    const [root] = box.children;
    w.enemies = [];
    w.tick++;
    see('', { phase: Phase.Won });
    const flowers = root.children.filter(({ tag }) => tag === 'em');
    expect(flowers).toHaveLength(5);
    expect(new Set(flowers.map(({ style }) => style.left)).size).toBe(5);
    // Its name is not read over them.
    expect([isOut(), box.classList.contains('named')]).toEqual([true, false]);
    pass(0.1, '¡Amanece!');
    expect([isOut(), root.classList.contains('gone')]).toEqual([false, true]);
    expect(box.children).toContain(root);
    vi.advanceTimersByTime(600);
    expect(box.children).not.toContain(root);
    w.spawnEnemy(Boss.EmberColossus, 0, 0);
    pass(1);
    expect(isOut()).toBe(true);
    expect(box.children[0]).not.toBe(root);
  });

  it('se va si se pierde con el jefe en pie, y en otra partida no queda nada de la anterior', () => {
    const { w, pass, see, reign, box, isOut } = table();
    w.spawnEnemy(Boss.NestQueen, 0, 0);
    pass(1);
    see('', { phase: Phase.Lost });
    expect([isOut(), reign.id, reign.low]).toEqual([false, -1, 0]);
    pass(1);
    expect(isOut()).toBe(true);
    const [root] = box.children;
    reign.begin();
    expect([isOut(), reign.id, reign.low, box.children.includes(root)]).toEqual([false, -1, 0, false]);
  });

  it('lo que va a recuperar crece con la espera, y nada fuera de ella', () => {
    const { w, pass, box } = table();
    const queen = w.spawnEnemy(Boss.NestQueen, 0, 0)!;
    queen.hp = queen.maxHp * 0.5;
    pass(1);
    expect(hasNone(seen(box, 'q'))).toBe(true);
    queen.state = 'mend';
    const at = (part: number): number => {
      queen.age = Math.round(ENEMIES[Boss.NestQueen].states.mend.ticks! * part);
      pass(0.04);
      return seen(box, 'q')[1] - 110;
    };
    const [early, late] = [at(0.2), at(1)];
    expect(early).toBeGreaterThan(0);
    expect(late).toBeGreaterThan(2 * early);
    queen.state = 'walk';
    pass(0.1);
    expect(hasNone(seen(box, 'q'))).toBe(true);
  });

  it('un nudo late al abrirse, una vez, y no los que ya estaban abiertos al llegar', () => {
    const { w, pass, box } = table();
    const [first, second] = BANES[Boss.EmberColossus].marks;
    const boss = w.spawnEnemy(Boss.EmberColossus, 0, 0)!;
    boss.hp = boss.maxHp * (first - 0.05);
    pass(1);
    const beats = (): number[] =>
      box.children[0].children.filter(({ tag }) => tag === 'b').map(({ animated }) => animated.length);
    expect(beats()).toEqual([0, 0]);
    boss.hp = boss.maxHp * (second - 0.05);
    pass(1);
    expect(beats()).toEqual([0, 1]);
  });

  it('sale de los bordes poco a poco; si solo cambia la ventana, ya está entera', () => {
    const { w, pass, box, reign } = table();
    /** How much of each of its pictures is on the page: what is left, its shine, what is lost and the two sides of a knot. */
    const inks = (): number[] => {
      const of = (tag: string): Fake[] => box.children[0].children.find((one) => one.tag === tag)!.children;
      const [alive, shines] = of('i');
      return [alive, shines.children[0], ...of('u'), ...of('b')].map(({ painted }) => painted.at(-1) ?? 0);
    };
    w.spawnEnemy(Boss.NestQueen, 0, 0);
    pass(0.5);
    growAll(0.3);
    const [early] = inks();
    growAll(1);
    const whole = inks();
    expect(early).toBeGreaterThan(0);
    expect(whole[0]).toBeGreaterThan(1.3 * early);
    expect(whole).toHaveLength(5);
    expect(Math.min(...whole)).toBeGreaterThan(50);
    expect(whole[3]).not.toBe(whole[4]);
    reign.fit();
    pass(0.1);
    growAll(0.1);
    expect(inks()[0]).toBe(whole[0]);
  });

  it('si cae mientras se rehacía, no le queda nada, y las flores salen desde el centro', () => {
    const { w, pass, box } = table();
    const queen = w.spawnEnemy(Boss.NestQueen, 0, 0)!;
    queen.hp = queen.maxHp * 0.4;
    queen.state = 'mend';
    queen.age = ENEMIES[Boss.NestQueen].states.mend.ticks!;
    pass(1);
    const part = (tag: string): Fake => box.children[0].children.find((one) => one.tag === tag)!;
    expect(part('q').children).toHaveLength(1);
    expect(hasNone(seen(box, 'q'))).toBe(false);
    w.enemies = [];
    pass(0.1);
    expect(hasNone(seen(box, 'i'))).toBe(true);
    expect(hasNone(seen(box, 'q'))).toBe(true);
    for (let i = 0; i < 4; i++) growAll(0.05);
    const inks = box.children[0].children
      .filter(({ tag }) => tag === 'em')
      .map((one) => one.children[0].painted.at(-1) ?? 0);
    expect(inks[2]).toBeGreaterThan(0);
    expect([inks[0], inks[4]]).toEqual([0, 0]);
    growAll(9);
  });

  it('avisa a la interfaz cada vez que sale, se retira o se quita', () => {
    const { w, pass, moves, reign, box, isOut } = table();
    const count = (what: () => void): number => {
      moves.mockClear();
      what();
      return moves.mock.calls.length;
    };
    w.spawnEnemy(Boss.NestQueen, 0, 0);
    pass(0.1);
    expect(count(() => pass(1))).toBe(1);
    w.enemies = [];
    pass(0.1);
    expect(count(() => pass(0.1, '¡Amanece!'))).toBe(1);
    expect(count(() => pass(3))).toBe(0);
    const second = w.spawnEnemy(Boss.EmberColossus, 0, 0)!;
    pass(1);
    expect(reign.low).toBe(60);
    // The one that was behind takes its place, but not before its time.
    w.enemies = [];
    w.spawnEnemy(Boss.WhiteHunger, 0, 0);
    expect(reign.id).toBe(second.id);
    pass(0.1);
    expect([isOut(), box.children[0] !== undefined]).toEqual([false, true]);
    expect(count(() => reign.begin())).toBe(1);
  });

  /** Which knots are open, and how many times each has said that something changes. */
  const knotsOf = (box: Fake): [boolean, number][] =>
    box.children[0].children
      .filter(({ tag }) => tag === 'b')
      .map(({ classList, animated }) => [classList.contains('open'), animated.length]);

  it('un nudo abierto no se cierra porque coma, ni vuelve a anunciar lo que ya pasó, tampoco si cambia la ventana', () => {
    const { w, pass, box, reign } = table();
    const queen = w.spawnEnemy(Boss.LastQueen, 0, 0)!;
    const [first] = BANES[Boss.LastQueen].marks;
    pass(1);
    queen.hp = queen.maxHp * (first - 0.02);
    pass(5);
    expect(knotsOf(box)[0]).toEqual([true, 1]);
    queen.state = 'eat';
    queen.hp = queen.maxHp * (first + 0.06);
    pass(0.1);
    expect(knotsOf(box)[0]).toEqual([true, 1]);
    reign.fit();
    pass(0.1);
    queen.hp = queen.maxHp * (first - 0.02);
    pass(0.1);
    expect(knotsOf(box)[0]).toEqual([true, 0]);
    expect(box.classList.contains('named')).toBe(false);
  });

  it('se cierra cuando la Reina se rehace, que tiene que volver a perder esa parte', () => {
    const { w, pass, box } = table();
    const queen = w.spawnEnemy(Boss.NestQueen, 0, 0)!;
    const [, second] = BANES[Boss.NestQueen].marks;
    pass(1);
    queen.hp = queen.maxHp * (second - 0.02);
    pass(0.1);
    queen.state = 'mend';
    pass(0.1);
    expect(knotsOf(box)[1]).toEqual([true, 1]);
    // What she gets back comes with the state after it.
    queen.state = 'walk';
    queen.hp = queen.maxHp * (second + 0.1);
    pass(0.1);
    expect(knotsOf(box)[1]).toEqual([false, 1]);
    queen.hp = queen.maxHp * (second - 0.02);
    pass(0.1);
    expect(knotsOf(box)[1]).toEqual([true, 2]);
  });

  it('a quien no ve la pantalla le dice que ha caído', () => {
    const { w, pass, box } = table();
    w.spawnEnemy(Boss.NestQueen, 0, 0);
    pass(1);
    w.enemies = [];
    pass(0.1);
    expect(box.attributes.get('aria-valuenow')).toBe('0');
  });

  it('no escribe nada en la página mientras nada cambia', () => {
    const { w, pass, box } = table();
    const boss = w.spawnEnemy(Boss.EmberColossus, 0, 0)!;
    pass(5);
    const full = box.children[0].children.find(({ tag }) => tag === 'i')!;
    const written: string[] = [];
    vi.spyOn(box, 'setAttribute').mockImplementation((name) => void written.push(name));
    let clip = full.style.clipPath;
    Object.defineProperty(full.style, 'clipPath', {
      get: () => clip,
      set(to: string) {
        clip = to;
        written.push(to);
      },
    });
    pass(1);
    expect(written).toEqual([]);
    boss.hp = boss.maxHp * 0.6;
    pass(1);
    expect(written).toEqual(['aria-valuenow', expect.stringContaining('inset')]);
  });
});
