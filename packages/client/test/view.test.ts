import { beforeEach, expect, it, vi } from 'vitest';
import { Biome, Boon, Crop, EnemyKind, Ev, Phase, computeShell } from '@ce/shared';
import { cardOf } from '../src/entities/events.ts';
import { JUST_IN_TIME, SAVED, WAKING } from '../src/entities/waking.ts';
import { View } from '../src/render/view.ts';
import { table } from './table.ts';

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
    Outing: class {},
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

it('la Reina cae mirando a la luz, que viene de delante, y los demás, como estaban', () => {
  const { view } = screen();
  const fallen: unknown[] = [],
    looked: unknown[] = [];
  Object.assign(view, {
    enemies: {
      last: () => ({ feet: { x: 3, y: 9 }, lift: 0, flip: -1 }),
      bosses: { falls: (...at: number[]) => void looked.push(at) },
    },
    oneShots: { add: (clip: unknown, x: number, y: number, { flip = 0 }) => void fallen.push([clip, x, y, flip]) },
  });
  Object.assign((view as unknown as { scene: { fx: object } }).scene.fx, { number() {}, puff() {}, flash() {} });
  for (const kind of [EnemyKind.Tick, EnemyKind.NestQueen]) view.showDeath(kind, 0, 0);
  expect(fallen).toEqual([
    ['tick.die', 3, 9, -1],
    ['nest-queen.die', 3, 9, 1],
  ]);
  // The camera goes to where she fell.
  expect(looked).toEqual([[3, 9]]);
});

it('al empezar otra partida se quita todo lo que se reproducía una vez, antes de lo primero que pasa en ella', () => {
  vi.stubGlobal('document', { hidden: false });
  const { host, game, view, deliver } = table();
  const did: string[] = [];
  view.undo = (guess?: number) => void did.push(`undo ${guess}`);
  view.show = () => void did.push('show');
  game.welcome(0, 2);
  deliver(20);
  did.length = 0;
  // Another stage goes on from this one.
  Object.assign(host.world, { biome: Biome.Volcano, route: Biome.Volcano, day: 2 });
  deliver(20);
  expect(did).not.toContain('undo undefined');
  host.world.phase = Phase.Lost;
  deliver(20);
  expect(did).not.toContain('undo undefined');
  did.length = 0;
  host.command(0, { t: 'restart' });
  host.world.events.push({ type: Ev.Boom, x: 0, y: 0, a: 0, target: 0 });
  deliver(20);
  expect(did.filter((what) => what === 'undo undefined')).toHaveLength(1);
  expect(did.indexOf('undo undefined')).toBeLessThan(did.indexOf('show'));
});

it('lo que se quita, se quita de los dibujos y de las chispas', () => {
  const { view } = screen();
  const undone: unknown[] = [];
  const undo = (guess?: number): void => void undone.push(guess);
  Object.assign(view, { scene: { fx: { undo } }, oneShots: { undo } });
  view.undo(7);
  view.undo();
  expect(undone).toEqual([7, 7, undefined, undefined]);
});
