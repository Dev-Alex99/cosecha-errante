import { expect, it } from 'vitest';
import { Descent } from '../src/render/descent.ts';

const DT = 1 / 60;
const [WHOLE, NEAR, WIDTH] = [1.08, 2, 1280];

/** From the whole beast to somebody at 100, 50. `follows`: how fast the camera goes after them, as in view.ts. */
function down(seconds: number, { to = NEAR, waited = true, calm = false } = {}) {
  const descent = new Descent(calm),
    camera = { x: -140, y: -20 };
  descent.begin(WHOLE, camera, waited);
  return Array.from({ length: Math.round(seconds / DT) }, () => {
    const scale = descent.step(DT, to);
    descent.move(camera, 100, 50, 1 - Math.exp(-DT * 7));
    return { ...camera, scale, dark: descent.dark, goes: descent.goes };
  });
}

it('sale de donde estaba y acaba en su sitio, sin ningún salto', () => {
  const all = down(2);
  expect(all[0].scale).toBeCloseTo(WHOLE, 2);
  expect(all[0].x).toBeCloseTo(-140, 0);
  expect(all.at(-1)!).toMatchObject({ scale: NEAR, x: expect.closeTo(100, 1), y: expect.closeTo(50, 1) });
  const jumps = all.slice(1).map(({ x, scale }, i) => [(x - all[i].x) * scale, scale / all[i].scale]);
  expect(Math.max(...jumps.map(([units]) => units))).toBeLessThan(WIDTH / 60);
  expect(Math.max(...jumps.map(([, times]) => times))).toBeLessThan(1.025);
});

it('hay un punto de la pantalla que no se mueve en todo el camino', () => {
  // Where the straight way between the two leaves the same point of the world.
  const still = (from: number, to: number) => (from * WHOLE - to * NEAR) / (WHOLE - NEAR);
  const all = down(1.3);
  for (const places of [
    all.map(({ x, scale }) => (still(-140, 100) - x) * scale),
    all.map(({ y, scale }) => (still(-20, 50) - y) * scale),
  ])
    expect(Math.max(...places) - Math.min(...places)).toBeLessThan(0.01);
});

it('va también entre dos sitios que se ven igual de lejos', () => {
  const all = down(2, { to: WHOLE });
  expect(all[42].x).toBeGreaterThan(-60);
  expect(all[42].x).toBeLessThan(60);
  expect(all.at(-1)!.x).toBeCloseTo(100, 1);
});

it('sin nada que bajar, va detrás de quien juega como siempre', () => {
  const descent = new Descent(false),
    camera = { x: 0, y: 0 };
  expect(descent.step(DT, NEAR)).toBe(NEAR);
  descent.move(camera, 10, 20, 0.5);
  expect(camera).toEqual({ x: 5, y: 10 });
  expect(descent.goes).toBe(false);
});

it('al llegar va detrás de quien juega, y otra bajada sale de donde esté entonces', () => {
  const descent = new Descent(false),
    camera = { x: -140, y: -20 };
  const go = (seconds: number, x: number, y: number) => {
    for (let i = 0; i < seconds / DT; i++) {
      descent.step(DT, NEAR);
      descent.move(camera, x, y, 1 - Math.exp(-DT * 7));
    }
  };
  descent.begin(WHOLE, camera, true);
  go(2, 100, 50);
  go(2, 300, -80);
  expect(camera).toEqual({ x: expect.closeTo(300, 1), y: expect.closeTo(-80, 1) });
  descent.begin(WHOLE, camera, true);
  go(DT, -200, 90);
  expect(camera).toEqual({ x: expect.closeTo(300, 0), y: expect.closeTo(-80, 0) });
  go(1.4, -200, 90);
  expect(camera).toEqual({ x: expect.closeTo(-200, 0), y: expect.closeTo(90, 0) });
});

it('dice que va hasta que llega, y a quien entra en una partida empezada lo lleva antes', () => {
  const lasts = (waited: boolean) => down(3, { waited }).filter(({ goes }) => goes).length * DT;
  expect(lasts(true)).toBeCloseTo(1.4, 1);
  expect(lasts(false)).toBeCloseTo(0.7, 1);
});

it('sin movimiento, oscurece un momento y al volver ya está allí', () => {
  const all = down(1, { calm: true }),
    there = all.findIndex(({ scale }) => scale === NEAR);
  // It only changes with nothing on the screen.
  for (const { x, scale } of all.slice(0, there)) expect({ x, scale }).toEqual({ x: -140, scale: WHOLE });
  expect(all[there - 1].dark).toBeGreaterThan(0.8);
  expect(all[there]).toMatchObject({ x: 100, y: 50, dark: expect.closeTo(1, 0) });
  expect(all.at(-1)).toMatchObject({ dark: 0, goes: false });
  expect(all.filter(({ dark }) => dark > 0).length * DT).toBeLessThan(0.5);
});
