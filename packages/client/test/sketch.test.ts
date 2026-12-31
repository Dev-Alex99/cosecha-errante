import { describe, expect, it } from 'vitest';
import { INK, RAMPS } from '../src/art/palette.ts';
import { buried, burst, cycle, film, wave } from '../src/art/parts.ts';
import { Sketch } from '../src/art/sketch.ts';

const [dark, , mid, , light] = RAMPS.corn;
const RAMP = RAMPS.corn;
/** As text: the step of the ramp of each pixel, `#` for ink. */
const text = ({ pixels, width }: Sketch): string[] =>
  Array.from({ length: pixels.length / width }, (_, y) =>
    pixels
      .slice(y * width, (y + 1) * width)
      .map((c) => (c === null ? '.' : c === INK ? '#' : String((RAMP as readonly string[]).indexOf(c))))
      .join(''),
  );

describe('el pincel', () => {
  it('da volumen: la luz viene de arriba a la izquierda, también si la forma está girada', () => {
    for (const turn of [0, 0.25, 0.4]) {
      const { pixels } = new Sketch(12, 12).ball(6, 6, 5, 5, RAMP, { turn });
      const step = (x: number, y: number): number => RAMP.indexOf(pixels[y * 12 + x] as (typeof RAMP)[number]);
      expect(step(4, 3)).toBe(4);
      expect(step(8, 9)).toBeLessThan(2);
    }
  });

  it('separa con una línea lo que tapa, y no pinta línea sobre el vacío', () => {
    const one = new Sketch(7, 3).rect(0, 0, 4, 3, mid).ball(4.5, 1.5, 1.4, 1.4, [light], { edge: INK });
    expect(text(one)).toEqual(['222#4..', '22#444.', '222#4..']);
  });

  it('al borde de la hoja, la línea no salta a la otra punta de la fila de al lado', () => {
    const full = (): Sketch => new Sketch(4, 3).rect(0, 0, 4, 3, mid);
    expect(text(full().ball(0.5, 1.5, 0.6, 0.6, [light], { edge: INK }))).toEqual(['#222', '4#22', '#222']);
    expect(text(full().ball(3.5, 1.5, 0.6, 0.6, [light], { edge: INK }))).toEqual(['222#', '22#4', '222#']);
  });

  it('un tubo que no va a ningún lado es un punto, y con un solo número tiene el mismo grueso entero', () => {
    const still = new Sketch(5, 5).tube(
      [
        [2.5, 2.5],
        [2.5, 2.5],
      ],
      [1.2, 1.2],
      [mid],
    );
    expect(text(still)).toEqual(['.....', '..2..', '.222.', '..2..', '.....']);
    expect(
      text(
        new Sketch(5, 3).tube(
          [
            [0, 1.5],
            [5, 1.5],
          ],
          [0.6],
          [mid],
        ),
      ),
    ).toEqual(['.....', '22222', '.....']);
  });

  it('un tubo pasa por donde se dice, con el grueso de cada extremo', () => {
    const rows = text(
      new Sketch(12, 7).tube(
        [
          [1, 3.5],
          [11, 3.5],
        ],
        [3, 0.5],
        [mid],
      ),
    );
    const thick = (x: number): number => rows.filter((row) => row[x] === '2').length;
    expect(thick(1)).toBeGreaterThan(thick(6));
    expect(thick(6)).toBeGreaterThan(thick(10));
    expect(thick(10)).toBe(1);
  });

  it('nada se sale de la hoja ni pasa al otro lado', () => {
    const one = new Sketch(4, 3).rect(-2, 1, 3, 1, mid).dot(4, 0, light).dot(-1, 2, light);
    expect(text(one)).toEqual(['....', '2...', '....']);
    expect(text(new Sketch(4, 3).dot(1, 3, light).dot(1, -1, light))).toEqual(['....', '....', '....']);
    expect(text(new Sketch(4, 3).add(one, 3, -1))).toEqual(['...2', '....', '....']);
    expect(text(new Sketch(4, 3).add(one, 4, 0))).toEqual(['....', '....', '....']);
  });

  it('estampa letras, cambia y borra lo pintado, y lo rodea de un contorno', () => {
    const one = new Sketch(4, 3).stamp('.a. aba', { a: dark, b: light }, 0, 0);
    expect(text(one)).toEqual(['.0..', '040.', '....']);
    expect(text(one.repaint((color) => (color === light ? null : color)))).toEqual(['.0..', '0.0.', '....']);
    expect(text(one.contour())).toEqual(['#0#.', '0#0#', '#.#.']);
  });

  it('un polígono ocupa lo que encierran sus esquinas', () => {
    const triangle = new Sketch(4, 4).poly(
      [
        [0, 0],
        [4, 0],
        [0, 4],
      ],
      mid,
    );
    expect(text(triangle)).toEqual(['222.', '22..', '2...', '....']);
  });
});

describe('lo que ya está pintado', () => {
  const [a, b] = [dark, light];
  /** Four by three, with something in the second row and in the third. */
  const some = (): Sketch => new Sketch(4, 3).dot(1, 1, a).dot(2, 2, b);

  it('se mira por su sitio, y fuera de la hoja no hay nada', () => {
    const sketch = some();
    expect([0, 5, 10, 12, -1].map((at) => sketch.colorAt(at))).toEqual([null, a, b, null, null]);
  });

  it('se recorre por filas, y nadie pasa por lo vacío', () => {
    const seen: unknown[] = [];
    some().each((color, x, y, at) => seen.push([color, x, y, at]));
    expect(seen).toEqual([
      [a, 1, 1, 5],
      [b, 2, 2, 10],
    ]);
    new Sketch(4, 3).each(() => expect.unreachable());
  });

  it('cambia de uno en uno, y quien pide la lista entera la tiene siempre al día', () => {
    const sketch = some();
    expect(text(sketch)).toEqual(['....', '.0..', '..4.']);
    sketch.set(0, b);
    sketch.set(5, null);
    sketch.set(12, a);
    sketch.set(-1, a);
    expect(text(sketch)).toEqual(['4...', '....', '..4.']);
    sketch.dot(3, 0, a);
    expect(text(sketch)).toEqual(['4..0', '....', '..4.']);
    sketch.repaint((color) => (color === a ? null : color));
    expect(text(sketch)).toEqual(['4...', '....', '..4.']);
  });

  it('lo que se añade lejos de lo que había se copia, se cambia y se rodea entero', () => {
    const sketch = some();
    sketch.set(3, a);
    expect(text(new Sketch(4, 3).add(sketch))).toEqual(['...0', '.0..', '..4.']);
    expect(text(new Sketch(4, 3).add(sketch, -1, 1))).toEqual(['....', '..0.', '0...']);
    expect(text(some().contour())).toEqual(['.#..', '#0#.', '.#4#']);
    expect(text(new Sketch(2, 2).contour())).toEqual(['..', '..']);
  });
});

describe('las piezas de los clips', () => {
  it('una capa que solo tiene algún fotograma está vacía en los demás, y la que no tiene ninguno no está', () => {
    const dot = (): Sketch => new Sketch(2, 1).dot(0, 0, mid);
    const { body, glow, ...rest } = film([{ body: dot() }, { body: dot(), glow: dot() }], { ticks: 3, loop: true });
    expect((body as Sketch[]).map(text)).toEqual([['2.'], ['2.']]);
    expect((glow as Sketch[]).map(text)).toEqual([['..'], ['2.']]);
    expect(rest).toEqual({ ticks: 3, loop: true });
  });

  it('un ciclo no repite al final el principio', () => {
    const turns: number[] = [];
    cycle(4, (turn) => {
      turns.push(turn);
      return {};
    });
    expect(turns).toEqual([0, 0.25, 0.5, 0.75]);
    expect(turns.map((turn) => Math.round(wave(turn)))).toEqual([0, 1, 0, -1]);
  });

  it('los trozos salen del centro, se alejan y encogen, y bajo tierra no se ve nada', () => {
    const at = (t: number): Sketch =>
      burst(new Sketch(41, 41), 20, 20, t, { angles: [0, 0.5], reach: 15, size: 4, ramp: RAMP });
    const size = (one: Sketch): number => one.pixels.filter(Boolean).length;
    const right = (one: Sketch): number => Math.max(...one.pixels.map((c, i) => (c ? i % 41 : 0)));
    expect(size(at(0.9))).toBeLessThan(size(at(0.3)) / 2);
    expect(right(at(0.9))).toBeGreaterThan(right(at(0.1)) + 5);
    expect(text(buried(at(0.1), 20)).findLastIndex((row) => /\d/.test(row))).toBe(19);
  });
});
