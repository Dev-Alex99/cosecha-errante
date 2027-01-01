import { beforeEach, describe, expect, it, vi } from 'vitest';
import { asleepFor, shutEyes, sleepFor } from '../src/asleep.ts';
import { INK, RAMPS } from '../src/art/palette.ts';
import { toPixel } from '../src/growth/brush.ts';
import { BigEye, opennessAt } from '../src/render/eye.ts';
import { Pixels, element } from './interface.ts';

it('la bestia entreabre el ojo en cuanto todo se apaga, parpadea una vez y lo abre entero', () => {
  // The screen takes 0.7 s to get dark.
  expect([0, 0.45].map(opennessAt)).toEqual([0, 0]);
  expect(opennessAt(0.7)).toBeGreaterThan(0.3);
  const seen = Array.from({ length: 141 }, (_, i) => opennessAt(i / 100));
  const blinks = seen.filter((open, i) => i > 60 && open === 0 && seen[i - 1] > 0);
  expect(blinks).toHaveLength(1);
  expect(Math.max(...seen.slice(0, 104))).toBeLessThan(0.6);
  expect(seen.at(-1)).toBe(1);
});

describe('de una tierra a otra', () => {
  const STEP = 1 / 60;
  let place: ReturnType<typeof element>,
    eye: BigEye,
    /** Seconds since they fell asleep. */
    time: number,
    shown: Uint32Array;
  const is = (name: string): boolean => place.classList.contains(name),
    wide = (): number => Number.parseFloat(place.style.getPropertyValue('--rx'));
  /** What only its iris has, and not its lids. */
  const LIT = new Set([RAMPS.corn[2], RAMPS.corn[3], RAMPS.pumpkin[2]].map(toPixel));
  const iris = (): number => shown.filter((one) => LIT.has(one)).length;

  beforeEach(() => {
    place = element();
    time = 0;
    vi.stubGlobal('ImageData', Pixels);
    vi.stubGlobal('innerWidth', 1280);
    vi.stubGlobal('innerHeight', 720);
    const canvas = {
      ...element(),
      getContext: () => ({
        putImageData: ({ data }: Pixels) => void (shown = new Uint32Array(data.buffer.slice(0))),
      }),
    };
    vi.stubGlobal('document', { querySelector: () => place, createElement: () => canvas });
    shutEyes(false);
    sleepFor(0);
    eye = new BigEye();
    return () => {
      // The next file reads it too.
      shutEyes(false);
      sleepFor(0);
      vi.unstubAllGlobals();
    };
  });
  /** Until then. They get there, and everybody wakes up, when `lands` says. */
  const until = (then: number, lands = Infinity): void => {
    while (time < then) {
      time += STEP;
      if (time >= lands) shutEyes(false);
      eye.step(STEP, time < lands ? Infinity : time - lands);
    }
  };

  it('no hay ojo mientras nadie duerme', () => {
    until(3);
    expect([is('eye'), is('gone'), place.style.getPropertyValue('--rx')]).toEqual([false, false, '']);
  });

  it('se abre a oscuras, y la tierra sale de su pupila hasta llenar la pantalla en unos dos segundos', () => {
    shutEyes(true);
    until(0.45, 0.9);
    expect(iris()).toBe(0);
    until(0.8, 0.9);
    expect(iris()).toBeGreaterThan(300);
    // Nothing is seen through it until they have got there.
    expect(is('eye')).toBe(false);
    until(1.25, 0.9);
    expect([is('eye'), wide()]).toEqual([true, 0]);
    until(1.5, 0.9);
    const some = wide();
    expect(some).toBeGreaterThan(0);
    expect(some).toBeLessThan(200);
    until(1.9, 0.9);
    expect(wide()).toBeGreaterThan(640);
    until(2, 0.9);
    expect([is('eye'), is('gone'), asleepFor()]).toEqual([false, true, 0]);
  });

  it('si tardan en llegar, la tierra espera y lo que se dice también', () => {
    shutEyes(true);
    until(3);
    expect([is('eye'), wide()]).toEqual([false, 0]);
    until(3.2, 3.1);
    expect([is('eye'), wide()]).toEqual([true, 0]);
    expect(asleepFor()).toBeGreaterThan(500);
    until(4.1, 3.1);
    expect([is('eye'), is('gone'), asleepFor()]).toEqual([false, true, 0]);
  });

  it('si al final nadie se va, el ojo se retira', () => {
    shutEyes(true);
    until(0.8);
    shutEyes(false);
    until(0.9);
    expect(wide()).toBe(0);
    const remove = vi.spyOn(eye.el, 'remove');
    until(1.3);
    expect(remove).toHaveBeenCalledOnce();
    expect([is('eye'), is('gone')]).toEqual([false, false]);
  });

  it('en el viaje siguiente vuelve a abrirse', () => {
    shutEyes(true);
    until(2, 0.9);
    expect(is('gone')).toBe(true);
    time = 0;
    shutEyes(true);
    until(1.5, 0.9);
    expect([is('eye'), is('gone')]).toEqual([true, false]);
    expect(wide()).toBeLessThan(200);
  });

  it('es un ojo: la pupila negra, el iris alrededor, y la piel de la bestia más allá de los párpados', () => {
    shutEyes(true);
    until(1.3, 0.9);
    const { width, height } = eye.el,
      middle = (height / 2) * width + width / 2;
    expect(shown).toHaveLength(width * height);
    const black = toPixel(INK),
      skin = new Set(RAMPS.hide.map(toPixel));
    expect(shown[middle]).toBe(black);
    expect([-20, 20].every((x) => shown[middle + x] !== black && !skin.has(shown[middle + x]))).toBe(true);
    // Around the iris there is no more eye, but no skin either until the lid.
    expect([shown[middle - 45], shown[middle + 45]]).toEqual([black, black]);
    expect(shown.filter((one) => skin.has(one)).length).toBeGreaterThan(1000);
    // Nothing gets to the corners of the picture, or it would be seen that it is one.
    expect([shown[0], shown[width - 1], shown[shown.length - width], shown.at(-1)]).toEqual([0, 0, 0, 0]);
    // It shines, and under the lid it is darker.
    expect(shown.filter((one) => one === toPixel(RAMPS.straw[4])).length).toBeGreaterThan(20);
    const shaded = [...shown].flatMap((one, i) =>
      one === toPixel(RAMPS.pumpkin[0]) ? [Math.floor(i / width) - height / 2] : [],
    );
    expect(shaded.length).toBeGreaterThan(5);
    expect(Math.max(...shaded)).toBeLessThan(-10);
  });

  it('sale de la oscuridad, y la tierra lo rodea a lo alto igual que a lo ancho', () => {
    const append = vi.spyOn(place, 'append');
    shutEyes(true);
    const clear: number[] = [];
    for (let t = 0; t < 1.3; t += 0.1) {
      until(t, 0.9);
      clear.push(Number(eye.el.style.opacity ?? 0));
    }
    expect(append.mock.calls).toEqual([[eye.el]]);
    expect([clear[1], clear.at(-1)]).toEqual([0, 1]);
    expect(clear).toEqual(clear.toSorted((a, b) => a - b));
    until(1.5, 0.9);
    const high = (): number => Number.parseFloat(place.style.getPropertyValue('--ry'));
    // As its pupil, higher than it is wide. In the end it goes out of the screen on every side.
    expect(high()).toBeGreaterThan(wide());
    expect(Number.parseFloat(place.style.getPropertyValue('--px'))).toBeGreaterThanOrEqual(1);
    until(1.9, 0.9);
    expect(high()).toBeGreaterThan(360);
  });

  it('solo se pinta cuando se mueve', () => {
    const before = (): Uint32Array => shown;
    shutEyes(true);
    until(1.5);
    const open = before();
    until(2.5);
    expect(before()).toBe(open);
  });

  it('la segunda vez, lo que tardó la primera ya no cuenta', () => {
    shutEyes(true);
    until(3);
    until(4.1, 3.1);
    expect(is('gone')).toBe(true);
    time = 0;
    shutEyes(true);
    until(1.25, 0.9);
    expect([is('eye'), wide()]).toEqual([true, 0]);
    expect(iris()).toBeGreaterThan(300);
    until(2, 0.9);
    expect([is('eye'), is('gone')]).toEqual([false, true]);
  });
});
