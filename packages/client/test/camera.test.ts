import { describe, expect, it } from 'vitest';
import { Outing, WHOLE, farScale } from '../src/render/camera.ts';
import { gameScale } from '../src/render/framing.ts';

const FRAME = 1 / 60;
/** How far the camera is in each frame of the next seconds. */
const watch = (outing: Outing, seconds: number, goesOn = true): number[] =>
  Array.from({ length: Math.round(seconds / FRAME) }, () => outing.step(FRAME, goesOn));

describe('la cámara se aleja al cambiar de bioma', () => {
  it('va, se queda unos segundos y vuelve, sin saltos', () => {
    const outing = new Outing();
    expect(watch(outing, 1)).toEqual(Array.from({ length: 60 }, () => 0));
    outing.start();
    const seen = watch(outing, 12);
    expect(Math.max(...seen)).toBe(1);
    expect(seen.filter((far) => far === 1).length * FRAME).toBeGreaterThan(5);
    expect(seen.at(-1)).toBe(0);
    expect(seen.filter((far) => far > 0).length * FRAME).toBeLessThan(10);
    const jumps = seen.map((far, i) => Math.abs(far - (seen[i - 1] ?? 0)));
    expect(Math.max(...jumps)).toBeLessThan(0.03);
  });

  it('si nadie la ha visto irse, ya está lejos, y vuelve igual', () => {
    const outing = new Outing();
    outing.start(false, true);
    const seen = watch(outing, 12);
    expect(seen[0]).toBe(1);
    expect(seen.filter((far) => far === 1).length * FRAME).toBeGreaterThan(5);
    expect(seen.at(-1)).toBe(0);
  });

  it('en un paso se queda más: la bestia mira antes el sol', () => {
    const lasts = (atPass: boolean): number => {
      const outing = new Outing();
      outing.start(atPass);
      return watch(outing, 20).filter((far) => far === 1).length * FRAME;
    };
    expect(lasts(true) - lasts(false)).toBeCloseTo(4, 1);
  });

  it('si hay algo que ver antes de cerca, espera a que acabe; si ya se había ido, no vuelve', () => {
    const outing = new Outing();
    outing.start(true);
    const near = Array.from({ length: 90 }, () => outing.step(FRAME, true, true));
    expect(Math.max(...near)).toBe(0);
    expect(watch(outing, 1.3).at(-1)).toBe(1);
    expect(outing.step(FRAME, true, true)).toBe(1);
  });

  it('vuelve antes si ya no hay nada que ver, desde donde esté', () => {
    for (const seconds of [0.4, 3]) {
      const outing = new Outing();
      outing.start();
      const before = watch(outing, seconds).at(-1)!,
        after = watch(outing, 2, false);
      expect(Math.abs(after[0] - before)).toBeLessThan(0.05);
      expect(after.at(-1)).toBe(0);
    }
  });

  it.each([
    [1280, 720, 1],
    [1366, 768, 1],
    [1920, 1080, 1],
    [2560, 1440, 1],
    [3440, 1440, 1],
    [1440, 900, 2],
  ])('desde lejos se ve la bestia entera y nada de donde ya no hay paisaje (%i x %i, %i)', (width, height, ratio) => {
    const scale = farScale(width, height, ratio);
    expect(scale).toBeLessThanOrEqual(gameScale(width, height, ratio));
    expect(width / scale).toBeLessThanOrEqual(1400.01);
    const whole = Math.min(width / WHOLE.width, height / WHOLE.height);
    expect(scale).toBeLessThanOrEqual(whole + 0.001);
  });
});
