import { describe, expect, it } from 'vitest';
import { MIN_VIEW, gameScale } from '../src/render/framing.ts';

describe('cuánto mundo se ve', () => {
  it('nunca es menos de 640x360, en ninguna ventana ni con ningún zoom', () => {
    for (const resolution of [0.5, 0.8, 1, 1.1, 1.25, 1.5, 1.75, 2])
      for (let width = 320; width <= 3840; width += 37)
        for (let height = 240; height <= 2160; height += 31) {
          const scale = gameScale(width, height, resolution);
          // Less than a pixel of the screen: see gameScale.
          expect((width * resolution + 1) / (scale * resolution)).toBeGreaterThanOrEqual(MIN_VIEW.width);
          expect((height * resolution + 1) / (scale * resolution)).toBeGreaterThanOrEqual(MIN_VIEW.height);
        }
  });

  it.each([
    [1280, 720, 1, 2],
    [1920, 1080, 1, 3],
    [3840, 2160, 1, 6],
    // The zoom at 110%: 1920 pixels, which the browser says are 1745.
    [1745, 981, 1.1, 3],
    [1440, 900, 2, 4],
    [1440, 900, 1, 2],
  ])('en %ix%i a %f, cada punto del dibujo son %i píxeles enteros', (width, height, resolution, pixels) => {
    expect(gameScale(width, height, resolution) * resolution).toBeCloseTo(pixels);
  });

  it('una ventana algo menor que 1280x720 no hace el juego diminuto', () => {
    expect(650 / gameScale(1366, 650, 1)).toBeCloseTo(MIN_VIEW.height);
    expect(480 / gameScale(700, 480, 1)).toBeLessThanOrEqual(MIN_VIEW.height * 1.5);
  });

  it('en un móvil en vertical se ve todo el ancho', () => {
    expect(390 / gameScale(390, 844, 2)).toBeGreaterThanOrEqual(MIN_VIEW.width);
  });
});
