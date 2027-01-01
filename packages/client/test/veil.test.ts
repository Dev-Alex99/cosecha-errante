import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  ENEMIES,
  EnemyKind,
  NO_OWNER,
  PLOTS,
  PLOTS_OPEN,
  Stage,
  type EnemyView,
  type PickupView,
  type PlayerView,
  type ShotView,
} from '@ce/shared';
import './all-cards.ts';
import { hasHead } from '../src/alerts.ts';
import type { Scenery } from '../src/sight.ts';
import { Veil, isBusy } from '../src/veil.ts';

const FAR = 5000;
/** Nothing near the middle but what is put there: the plots are where they always are. */
const scene = (o: {
  x?: number;
  y?: number;
  stage?: number;
  team?: object[];
  enemies?: object[];
  shots?: object[];
  loot?: object[];
}) =>
  ({
    me: 0,
    x: o.x ?? FAR,
    y: o.y ?? 0,
    b: {
      players: [{ id: 0, x: 0, y: 0 }, ...(o.team ?? [])] as PlayerView[],
      plots: PLOTS.map(() => ({
        stage: o.stage ?? Stage.Empty,
        crop: 0,
        progress: 0,
        patient: false,
        compost: false,
        wild: false,
        frozen: false,
        waits: false,
      })),
      enemies: new Map((o.enemies ?? []).map((e, i) => [i, e as EnemyView])),
      shots: new Map((o.shots ?? []).map((s, i) => [i, s as ShotView])),
      pickups: new Map((o.loot ?? []).map((k, i) => [i, k as PickupView])),
    },
  }) satisfies Scenery;
/** A square of 20 units around a point. */
const around = (x: number, y: number) => ({ left: x - 10, right: x + 10, top: y - 10, bottom: y + 10 });

it('por la vida de un jefe se ve a quien juega y la cabeza del jefe, pero no al resto', () => {
  const middle = around(0, 0);
  expect(hasHead(middle, scene({}))).toBe(false);
  expect(hasHead(middle, scene({ x: 0 }))).toBe(true);
  expect(hasHead(middle, scene({ team: [{ id: 1, x: 5, y: 5 }] }))).toBe(true);
  expect(hasHead(middle, scene({ enemies: [{ kind: EnemyKind.Nest, x: 5, y: 5 }] }))).toBe(false);
  const queen = (x: number, y: number): boolean =>
    hasHead(middle, scene({ enemies: [{ kind: EnemyKind.LastQueen, x, y }] }));
  // Its feet and its gown do not count, and it can look to both sides.
  expect([queen(0, 5), queen(0, 50), queen(30, 60), queen(-30, 60)]).toEqual([false, true, true, true]);
  expect([queen(60, 60), queen(0, 110)]).toEqual([false, false]);
});

it('ve lo que hay detrás: jugadores, enemigos, parcelas y botín, y nada más', () => {
  const middle = around(0, 0);
  // Where the server says that this player is does not count: they have already gone from there.
  expect(isBusy(middle, scene({}))).toBe(false);
  expect(isBusy(middle, scene({ x: 0 }))).toBe(true);
  expect(isBusy(middle, scene({ team: [{ id: 1, x: 5, y: 5 }] }))).toBe(true);
  expect(isBusy(middle, scene({ enemies: [{ kind: EnemyKind.Nest, x: 5, y: 5 }] }))).toBe(true);
  expect(isBusy(middle, scene({ loot: [{ x: 5, y: 5 }] }))).toBe(true);
  const shot = (owner: number, x = 5): boolean => isBusy(middle, scene({ shots: [{ owner, x, y: 5 }] }));
  expect([shot(NO_OWNER), shot(NO_OWNER, 60), shot(1)]).toEqual([true, false, false]);
  const elsewhere = { x: 60, y: 5 };
  expect(isBusy(middle, scene({ team: [{ id: 1, ...elsewhere }], loot: [elsewhere] }))).toBe(false);
  // Each of them, also those that opened with the team, and only while they are there.
  for (const { x, y } of PLOTS) expect(isBusy(around(x, y), scene({}))).toBe(true);
  const alone = scene({});
  alone.b.plots.length = PLOTS_OPEN[0];
  expect(isBusy(around(PLOTS.at(-1)!.x, PLOTS.at(-1)!.y), alone)).toBe(false);
});

it('cuenta lo que ocupa el dibujo, no solo el sitio en el que está', () => {
  const middle = around(0, 0);
  const nest = (x: number, y: number): boolean => isBusy(middle, scene({ enemies: [{ kind: EnemyKind.Nest, x, y }] }));
  const { radius } = ENEMIES[EnemyKind.Nest];
  // On each side, and it is taller upwards: its feet are almost at its place.
  expect([nest(-10 - radius, 0), nest(10 + radius, 0), nest(0, 10 + 2 * radius)]).toEqual([true, true, true]);
  expect([nest(-10 - 3 * radius, 0), nest(10 + 3 * radius, 0)]).toEqual([false, false]);
  expect([nest(0, -10 - radius), nest(0, 10 + 4 * radius)]).toEqual([false, false]);
  // A wasp flies over its place.
  const above = (kind: EnemyKind): boolean => isBusy(middle, scene({ enemies: [{ kind, x: 0, y: 40 }] }));
  expect([above(EnemyKind.Wasp), above(EnemyKind.Locust)]).toEqual([true, false]);
  // A plant is taller than an empty plot.
  const overPlot = around(PLOTS[0].x, PLOTS[0].y - 30);
  expect(isBusy(overPlot, scene({}))).toBe(false);
  expect(isBusy(overPlot, scene({ stage: Stage.Ripe }))).toBe(true);
  // The dial of the one that is about to wake up goes higher.
  const overPlant = around(PLOTS[0].x, PLOTS[0].y - 60);
  expect(isBusy(overPlant, scene({ stage: Stage.Ripe }))).toBe(false);
  expect(isBusy(overPlant, scene({ stage: Stage.Restless }))).toBe(true);
});

/** A part of the interface, in CSS pixels. */
function panel(left: number, top: number, right: number, bottom: number) {
  const el = {
    box: { left, top, right, bottom },
    asked: 0,
    changes: [] as boolean[],
    getBoundingClientRect() {
      el.asked++;
      return el.box;
    },
    classList: { toggle: (_: string, on: boolean) => void el.changes.push(on) },
  };
  return el;
}
const veilOver = (...panels: ReturnType<typeof panel>[]) => new Veil(panels as unknown as HTMLElement[]);

beforeEach(() => {
  vi.stubGlobal('innerWidth', 1280);
  vi.stubGlobal('innerHeight', 720);
});
afterEach(() => void vi.unstubAllGlobals());

it('deja ver a través de la parte que tapa algo, y solo de esa, mientras lo tapa', () => {
  // Two units in from the corner of a screen that starts in (-320, -180), at two pixels per unit.
  const over = panel(600, 340, 680, 380),
    beside = panel(0, 0, 40, 20),
    empty = panel(640, 360, 640, 360);
  const veil = veilOver(over, beside, empty);
  const sight = { x: -320, y: -180, scale: 2 };
  veil.update(scene({ x: 0 }), sight);
  veil.update(scene({ x: 0 }), sight);
  expect([over.changes, beside.changes, empty.changes]).toEqual([[true], [], []]);
  // The camera goes away, and it is noticed with the next news.
  const same = scene({ x: 0 });
  veil.update(same, sight);
  veil.update(same, { ...sight, x: -200 });
  expect(over.changes).toEqual([true]);
  veil.update(scene({ x: 0 }), { ...sight, x: -200 });
  expect(over.changes).toEqual([true, false]);
  veil.update(scene({ x: 0 }), { ...sight, y: -100 });
  expect(over.changes).toEqual([true, false]);
});

it('lo que se va pronto solo se aparta si tapa a alguien o algo a punto de despertar, no por un bancal', () => {
  const [stays, brief] = [panel(0, 0, 1280, 720), panel(0, 0, 1280, 720)];
  const veil = new Veil([stays] as unknown as HTMLElement[], [brief] as unknown as HTMLElement[]);
  const sight = { x: -320, y: -180, scale: 2 };
  veil.update(scene({ x: FAR }), sight);
  expect([stays.changes, brief.changes]).toEqual([[true], []]);
  veil.update(scene({ x: 0 }), sight);
  veil.update(scene({ x: FAR, stage: Stage.Ripe }), sight);
  veil.update(scene({ x: FAR, stage: Stage.Restless }), sight);
  expect(brief.changes).toEqual([true, false, true]);
  veil.update(scene({ x: FAR, shots: [{ x: 0, y: 0, owner: 0 }] }), sight);
  veil.update(scene({ x: FAR, shots: [{ x: 0, y: 0, owner: NO_OWNER }] }), sight);
  expect(brief.changes.slice(3)).toEqual([false, true]);
});

it('una parte tapa hasta donde llega, también por la derecha y por abajo', () => {
  // From (100, 50) to (120, 60) in the world.
  const one = panel(200, 100, 240, 120),
    veil = veilOver(one);
  const covers = (x: number, y: number): boolean => {
    one.changes.length = 0;
    veil.update(scene({ x: FAR }), { x: 0, y: 0, scale: 2 });
    veil.update(scene({ x, y }), { x: 0, y: 0, scale: 2 });
    return one.changes.at(-1) ?? false;
  };
  expect([covers(125, 55), covers(140, 55), covers(110, 80), covers(110, 90)]).toEqual([true, false, true, false]);
});

it('solo vuelve a medir la interfaz si ha cambiado ella o la ventana', () => {
  const one = panel(0, 0, 10, 10),
    veil = veilOver(one);
  const look = (): number => {
    veil.update(scene({}), { x: 0, y: 0, scale: 2 });
    return one.asked;
  };
  expect([look(), look()]).toEqual([1, 1]);
  veil.stale = true;
  expect([look(), look()]).toEqual([2, 2]);
  vi.stubGlobal('innerWidth', 1000);
  expect([look(), look()]).toEqual([3, 3]);
  vi.stubGlobal('innerHeight', 600);
  expect([look(), look()]).toEqual([4, 4]);
});

it('donde hay mucho que leer se ve además si detrás hay alguien o algo que viene, y no un bancal', () => {
  const [cards, rest] = [panel(0, 0, 1280, 720), panel(0, 0, 1280, 720)].map((one) =>
    Object.assign(one, { on: new Set<string>() }),
  );
  for (const one of [cards, rest])
    one.classList.toggle = (name, on) => {
      if (on) one.on.add(name);
      else one.on.delete(name);
    };
  const all = [cards, rest] as unknown as HTMLElement[],
    veil = new Veil(all, [], [], [all[0]]);
  const look = (there: Parameters<typeof scene>[0]): string[] => {
    veil.update(scene(there), { x: -320, y: -180, scale: 2 });
    return [[...cards.on].join(' '), [...rest.on].join(' ')];
  };
  expect(look({ x: FAR, stage: Stage.Ripe })).toEqual(['veiled', 'veiled']);
  expect(look({ x: 0 })[0].split(' ').toSorted()).toEqual(['peopled', 'veiled']);
  expect(look({ x: FAR })).toEqual(['veiled', 'veiled']);
  expect(look({ x: FAR, shots: [{ x: 0, y: 0, owner: NO_OWNER }] })[0]).toContain('peopled');
  cards.box = { left: 0, top: 0, right: 0, bottom: 0 };
  veil.stale = true;
  expect(look({ x: 0 })).toEqual(['', 'veiled']);
});

it('baja lo que taparían las esquinas de arriba, todo junto, y nada por las demás partes', () => {
  const veil = veilOver(panel(0, 0, 100, 60), panel(500, 0, 600, 90), panel(200, 0, 400, 50));
  const sight = { x: -300, y: -100, scale: 2 };
  veil.update(scene({ x: FAR }), sight);
  /** Two of 20 by 10 side by side, held by the middle of their foot, and one that is not seen. */
  const moved = (left: number, top: number): number[] => {
    const one = (x: number, visible = true) => ({
      x,
      y: top + 10,
      width: 20,
      height: 10,
      anchor: { x: 0.5, y: 1 },
      visible,
    });
    const pictures = [one(left + 10), one(left + 30), one(FAR, false)];
    veil.below(pictures, sight);
    return pictures.slice(0, 2).map(({ y }) => y - 10 - top);
  };
  // The second panel takes from -50 to 0 across, and down to -55.
  expect(moved(-60, -90)).toEqual([35, 35]);
  expect(moved(-60, -60.4)).toEqual([6, 6]);
  // Beside it, under it and out of the screen. With the second picture alone it is enough.
  expect([moved(-60, -55), moved(-90, -90), moved(0, -90), moved(-60, -110)].flat()).toEqual(Array(8).fill(0));
  expect(moved(-89, -90)).toEqual([35, 35]);
  expect(moved(-290, -90)).toEqual([20, 20]);
  // The third one says things that come and go: nothing jumps because of them.
  expect(moved(-180, -90)).toEqual([0, 0]);
  expect(() => veil.below([], sight)).not.toThrow();
});
