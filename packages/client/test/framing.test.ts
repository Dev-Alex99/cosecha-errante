import { describe, expect, it } from 'vitest';
import { ARENA_RY, HILL, MOUTH, WAY } from '@ce/shared';
import { MIN_VIEW, follow, gameScale, gaze, interfaceScale, lastSeen } from '../src/render/framing.ts';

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

  it('con los dedos todo es más grande en un teléfono, sin ver nunca menos de lo que toca', () => {
    // Without the bars of the browser, and with them: then the scale gives way.
    expect(gameScale(844, 390, 2, true)).toBeCloseTo(1.3);
    expect(gameScale(844, 340, 2, true)).toBeCloseTo(340 / MIN_VIEW.height);
    expect(gameScale(667, 375, 2, true)).toBeCloseTo(667 / MIN_VIEW.width);
    // With a mouse, a window of that size stays as it was.
    expect(gameScale(844, 390, 2)).toBeCloseTo(1);
    // A tablet already sees it large.
    for (const [width, height] of [
      [1180, 820],
      [1366, 1024],
    ] as const)
      expect(gameScale(width, height, 2, true)).toBe(gameScale(width, height, 2));
    for (let width = 560; width <= 1400; width += 37)
      for (let height = 300; height <= 1024; height += 31) {
        const scale = gameScale(width, height, 2, true);
        expect(scale).toBeGreaterThanOrEqual(gameScale(width, height, 2));
        expect(width / scale).toBeGreaterThanOrEqual(MIN_VIEW.width - 1);
        expect(height / scale).toBeGreaterThanOrEqual(MIN_VIEW.height - 1);
      }
  });
});

describe('cuánto crece la interfaz', () => {
  it.each([
    [640, 360, 1, 1],
    [1280, 720, 1, 1],
    [1366, 768, 1, 1],
    [1600, 900, 1, 1],
    [1920, 1080, 1, 1.5],
    // With the bars of the browser, and in a screen much wider than tall.
    [1920, 911, 1, 1.5],
    [2560, 1080, 1, 1.5],
    [2560, 1440, 1, 2],
    [3840, 2160, 1, 3],
    // With the zoom of the browser, the same pixels on the screen: as many as those of the world.
    [2133, 1200, 0.9, 3 / 0.9 / 2],
    [1745, 981, 1.1, 3 / 1.1 / 2],
    [1706, 960, 1.5, 4 / 1.5 / 2],
    [2194, 1234, 1.75, 6 / 1.75 / 2],
  ])('en %ix%i a %f, %f veces', (width, height, resolution, larger) => {
    expect(interfaceScale(width, height, resolution)).toBeCloseTo(larger);
  });

  it('sus puntos son enteros y nunca mayores que los del mundo, y cabe siempre como a 1280x561', () => {
    for (const resolution of [1, 1.1, 1.25, 1.5, 2])
      for (let width = 320; width <= 3840; width += 37)
        for (let height = 240; height <= 2160; height += 31) {
          const larger = interfaceScale(width, height, resolution);
          expect(larger).toBeGreaterThanOrEqual(1);
          if (larger === 1) continue;
          const pixel = 2 * larger * resolution;
          expect(pixel).toBeCloseTo(Math.round(pixel));
          expect(2 * larger).toBeLessThanOrEqual(gameScale(width, height, resolution) + 1e-9);
          expect(width / larger).toBeGreaterThanOrEqual(1279);
          expect(height / larger).toBeGreaterThanOrEqual(560);
        }
  });

  it('con los dedos no crece: lo que se toca ya tiene su tamaño', () => {
    expect(interfaceScale(1920, 1080, 2, true)).toBe(1);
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
  // At the village, all that somebody sees who has crossed over to it, and nothing else for whoever stays.
  const there = [-250, 230, 370, WAY.to.x, 700].map((x) => lastSeen(x, true).right);
  expect(there.slice(0, 2)).toEqual([370, 450]);
  expect(there).toEqual(there.toSorted((a, b) => a - b));
  expect(there[3]).toBeGreaterThan(HILL.x + HILL.rx);
  expect(there[4]).toBe(there[3]);
});

it('desde cualquier punto del pueblo se ve casi todo él, y nunca se pierde de vista a quien juega', () => {
  const half = MIN_VIEW.width / 2,
    out = { x: 0, y: 0 };
  for (let x = 530; x <= HILL.x + HILL.rx; x += 20) {
    gaze(x, HILL.y, out);
    expect(Math.abs(out.x - x)).toBeLessThan(half - 100);
    // The buildings go from 541 to 891.
    expect(out.x - half).toBeLessThan(545);
    expect(out.x + half).toBeGreaterThan(885);
  }
  // Whoever is still on the way there is in the middle of the screen, as always.
  gaze(WAY.from.x, WAY.from.y, out);
  expect(out).toEqual(WAY.from);
});

it('mira un poco hacia donde apunta quien juega, sin salirse de la bestia ni del pueblo', () => {
  const out = { x: 0, y: 0 };
  const at = (x: number, y: number, aim: number, atVillage = false, height = 360): { x: number; y: number } => {
    follow({ x, y, aim }, atVillage, 640, height, out);
    return { x: Math.round(out.x), y: Math.round(out.y) };
  };
  expect(at(10, 20, 0)).toEqual({ x: 26, y: 20 });
  expect(at(10, 20, Math.PI / 2)).toEqual({ x: 10, y: 30 });
  // Its edges, where there is nothing else to see.
  expect(at(-280, 0, Math.PI).x).toBe(lastSeen(-280).left + 320);
  expect(at(280, 0, 0).x).toBe(lastSeen(280).right - 320);
  expect([at(0, 170, 1).y, at(0, -170, -1).y]).toEqual([ARENA_RY + 48 - 180, -(ARENA_RY + 48 - 180)]);
  // A screen higher than the beast stays in the middle.
  expect(at(0, 100, 0, false, 900).y).toBe(0);
  // Among the ruins, towards the middle of the village.
  const among = { x: 0, y: 0 };
  gaze(HILL.x - 60, HILL.y + 20, among);
  expect(at(HILL.x - 60, HILL.y + 20, Math.PI / 2, true).x).toBe(Math.round(among.x));
  expect(at(HILL.x - 60, HILL.y + 20, 0).x).toBe(lastSeen(HILL.x).right - 320);
  expect(at(HILL.x - 60, HILL.y + 20, 0, false, 100).y).toBe(HILL.y + 20);
});
