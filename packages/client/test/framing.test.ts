import { describe, expect, it } from 'vitest';
import { ARENA_RX, MOUTH } from '@ce/shared';
import { LOOKS_AT_HER } from '../src/entities/pass.ts';
import { MIN_VIEW, gameScale, lastLook, lastSeen } from '../src/render/framing.ts';

describe('cuánto mundo se ve', () => {
  it('nunca es menos de 560x300, en ninguna ventana ni con ningún zoom', () => {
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
    // Windows with the bars of the browser: the same as the full screen.
    [1366, 641, 1, 2],
    [1920, 911, 1, 3],
    [1920, 950, 1, 3],
    [2560, 1300, 1, 4],
    // The zoom at 110%: 1920 pixels, which the browser says are 1745.
    [1745, 981, 1.1, 3],
    [1440, 900, 2, 5],
    [1440, 900, 1, 2],
  ])('en %ix%i a %f, cada punto del dibujo son %i píxeles enteros', (width, height, resolution, pixels) => {
    expect(gameScale(width, height, resolution) * resolution).toBeCloseTo(pixels);
  });

  it('una ventana pequeña no hace el juego diminuto', () => {
    // Whole pixels would show 1024 units, almost twice as much as they must.
    expect(1024 / gameScale(1024, 576, 1)).toBeCloseTo(MIN_VIEW.width);
    expect(700 / gameScale(700, 480, 1)).toBeLessThanOrEqual(MIN_VIEW.width * 1.5);
  });

  it('en un móvil en vertical se ve todo el ancho', () => {
    expect(390 / gameScale(390, 844, 2)).toBeGreaterThanOrEqual(MIN_VIEW.width);
  });
});

it('la cabeza de la bestia entra en la pantalla al acercarse a su boca, poco a poco', () => {
  const at = [-250, 0, 150, 190, MOUTH.x, 290].map((x) => lastSeen(x).right);
  expect(at.slice(0, 3)).toEqual([370, 370, 370]);
  expect(at[3]).toBeGreaterThan(370);
  expect(at[3]).toBeLessThan(at[4]);
  expect(at.slice(4)).toEqual([450, 450]);
  // Whoever feeds it is still on the screen, also on the smallest one.
  expect(at[4] - MIN_VIEW.width).toBeLessThan(MOUTH.x - 100);
  expect(lastSeen(290).left).toBe(-370);
});

it('quien gana mira primero a la que cae y después al sol, que sale por delante de la bestia', () => {
  const look = { x: 0, y: 0, follows: 0 },
    fell = { x: -120, y: 40 };
  lastLook(fell, 1, 640, look);
  expect(look.x).toBe(fell.x);
  // All of her, and not her feet, is in the middle.
  expect(fell.y - look.y).toBeGreaterThan(50);
  expect(fell.y - look.y).toBeLessThan(100);
  lastLook(fell, LOOKS_AT_HER, 640, look);
  expect(look.x + 320).toBe(lastSeen(ARENA_RX).right);
  expect(look.y).toBe(0);
  // Slower: everybody goes over the whole shell with it.
  const { follows } = look;
  lastLook(fell, 0, 640, look);
  expect(look.follows).toBeGreaterThan(follows);
  // Where all of it fits, it stays in the middle.
  lastLook(fell, Infinity, 2000, look);
  expect(look.x).toBe(0);
});
