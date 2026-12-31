import { beforeEach, expect, it, vi } from 'vitest';
import { Boon, Crop, Ev, computeShell } from '@ce/shared';
import { cardOf } from '../src/entities/events.ts';
import { JUST_IN_TIME, SAVED, WAKING } from '../src/entities/waking.ts';
import { View } from '../src/render/view.ts';

let calm = false;
beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: calm }));
  return () => vi.unstubAllGlobals();
});

/** The real screen, without a browser: it only says which clips it plays, and where. */
function screen(window = { left: -320, top: -180, width: 640, height: 360 }) {
  const played: { clip: unknown; x: number; y: number }[] = [];
  const view = new View();
  Object.assign(view, {
    window,
    assets: { clip: (name: string) => name },
    scene: { fx: { jolt() {}, sudden() {}, add() {} } },
    oneShots: {
      add: (clip: unknown, x: number, y: number, { lift = 0 } = {}) => void played.push({ clip, x, y: y - lift }),
    },
  });
  return { view, played };
}

it('lo que cruza el suelo al despertar o al salvarla no lo ve quien pide menos movimiento', () => {
  const wakes = cardOf({ type: Ev.Awaken, x: 0, y: 0, a: Crop.Corn, target: 0 });
  const clips = (): unknown[] => {
    const { view, played } = screen();
    for (const act of [wakes, SAVED, JUST_IN_TIME]) view.show(act, 0, 0, Crop.Corn);
    return played.map(({ clip }) => clip);
  };
  calm = false;
  const all = clips();
  expect(all).toHaveLength(6);
  calm = true;
  expect(clips()).toEqual([wakes, SAVED, JUST_IN_TIME].map(({ clip }) => clip));
  expect(all).toEqual(expect.arrayContaining(clips()));
});

it('lo que lee quien la salva va por encima de quien esté más arriba, él o la planta', () => {
  const { view, played } = screen();
  view.cheer({ x: 10, y: 50 }, 70);
  view.cheer({ x: 10, y: 50 }, 30);
  expect(played).toEqual([
    { clip: WAKING.cheer, x: 10, y: 3 },
    { clip: WAKING.cheer, x: 10, y: -17 },
  ]);
});

it('lo construido en el caparazón está cuando llega su parte del código, sin volver a levantarse', () => {
  const { view } = screen();
  const built: unknown[] = [];
  const part = {
    Lands: { open: () => null },
    Works: class {
      build(...what: unknown[]): void {
        built.push(what);
      }
    },
  } as unknown as Parameters<View['addLands']>[0];
  Object.assign(view, { app: {} });
  const shell = computeShell([Boon.Well]);
  // It was chosen in front of everybody, but the code was not there yet.
  view.raise(shell, true);
  view.addLands(part);
  expect(built).toEqual([[shell, false]]);
  view.raise(shell, true);
  expect(built[1]).toEqual([shell, true]);
});
