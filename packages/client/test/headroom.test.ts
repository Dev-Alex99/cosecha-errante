import { expect, it } from 'vitest';
import { Boss, EnemyKind, Leg } from '@ce/shared';
import './all-cards.ts';
import { Headroom } from '../src/render/headroom.ts';
import type { FrameData } from '../src/render/moment.ts';

const H = 300,
  W = 560;
/** Frame by frame with the boss and the player there, and the screen where it would be without it. */
function play(
  seconds: number,
  {
    boss = { x: 0, y: -110 },
    player = 0,
    state = 'walk',
    kind = Boss.LastQueen as EnemyKind,
    low = 60,
    middle = -40,
    leg = Leg.LastNight as Leg,
  } = {},
  one = new Headroom({ id: 1, low }),
): { lifts: number[]; one: Headroom } {
  const enemies = new Map([[1, { id: 1, kind, hp: 1, state, ...boss }]]);
  const f = { x: 0, y: player, b: { leg, enemies } } as unknown as FrameData;
  const lifts = Array.from({ length: seconds * 60 }, () => one.step(1 / 60, f, 0, middle, W, H, 3));
  return { lifts, one };
}

it('sube poco a poco, hasta que la cabeza del jefe queda por debajo de su vida', () => {
  const { lifts } = play(6);
  const top = -40 - lifts.at(-1)! - H / 2;
  // 60 px of the page are 20 units.
  expect(-110 + 22 - 71 - 30 - (top + 20)).toBeGreaterThan(0);
  const jumps = lifts.map((lift, i) => lift - (lifts[i - 1] ?? 0));
  expect(Math.max(...jumps)).toBeLessThan(0.8);
  expect(Math.min(...jumps)).toBeGreaterThanOrEqual(0);
});

it('nunca saca de la pantalla a quien juega, ni aunque corra hacia abajo', () => {
  const { one } = play(6);
  for (const player of [-40, 0, 25, 43]) {
    const [lift] = play(1 / 60, { player }, one).lifts;
    expect(player).toBeLessThanOrEqual(-40 - lift + H / 2 - 40);
  }
});

it('sin jefe a la vista, escondido o demasiado lejos, se queda donde estaba', () => {
  const still = (what: Parameters<typeof play>[1]): number => play(6, what).lifts.at(-1)!;
  expect(still({ low: 0 })).toBe(0);
  expect(still({ boss: { x: 0, y: 40 } })).toBe(0);
  expect(still({ boss: { x: 290, y: -110 } })).toBe(0);
  expect(still({ state: 'dive' })).toBe(0);
  expect(still({ boss: { x: 0, y: -260 } })).toBe(0);
  expect(still({ leg: Leg.Village })).toBe(0);
});
