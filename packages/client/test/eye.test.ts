import { beforeEach, describe, expect, it, vi } from 'vitest';
import { asleepFor, shutEyes, sleepFor } from '../src/asleep.ts';
import { RAMPS } from '../src/art/palette.ts';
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
});
