import { expect, it, vi } from 'vitest';
import {
  BOMB,
  Difficulty,
  ENEMIES,
  EnemyKind,
  Ev,
  computeStats,
  OFFERED,
  UPGRADES,
  Upgrade,
  type RunState,
  type UpgradeId,
} from '@ce/shared';
import type { Assets } from '../src/art/atlas.ts';
import { cardOf } from '../src/entities/events.ts';
import { ENEMY_CARDS, UPGRADE_CARDS } from '../src/entities/index.ts';
import { Icons } from '../src/icons.ts';
import type { Fx } from '../src/render/fx.ts';
import { standingOf } from '../src/upgrades.ts';

const { HardGrain, LongEmber, HeavyPulp } = Upgrade;
const run = (sap: number, upgrades: UpgradeId[], offer: UpgradeId[]): RunState => ({
  difficulty: Difficulty.Normal,
  leader: 0,
  sap,
  players: [
    { id: 0, upgrades: [HeavyPulp], offer: [] },
    { id: 1, upgrades, offer },
  ],
});

it('cada carta dice con los números del juego qué cambia para quien la lee', () => {
  const { cards } = standingOf(run(2, [], [...OFFERED]), 1, null);
  expect(cards.map(({ id, name, text }) => [id, name, text])).toEqual([
    [HardGrain, 'Grano duro', 'Cada grano quita 12 y no 11, y abre nidos'],
    [LongEmber, 'Brasa larga', 'El chile quema 3 s y no 2'],
    [HeavyPulp, 'Pulpa pesada', 'La calabaza alcanza un 20% más lejos'],
  ]);
  for (const id of OFFERED) expect(Object.keys(UPGRADE_CARDS)).toContain(String(id));
  expect(new Set(OFFERED.map((id) => UPGRADES[id].name)).size).toBe(OFFERED.length);
});

it('cuenta lo que espera a quien mira, y lo que ya tiene', () => {
  const offer = [LongEmber, HeavyPulp];
  expect(standingOf(run(9, [HardGrain], offer), 1, null)).toMatchObject({ sap: 9, waiting: 2, taken: [HardGrain] });
  expect(standingOf(run(9, [HardGrain], offer), 0, null)).toMatchObject({ waiting: 0, taken: [HeavyPulp], cards: [] });
  // The game has already forgotten them, or does not know them yet.
  expect(standingOf(run(9, [], offer), 3, null)).toMatchObject({ waiting: 0, taken: [], cards: [] });
  expect(standingOf(run(2, [Upgrade.Trial], [Upgrade.Trial]), 1, null)).toMatchObject({ taken: [], cards: [] });
});

it('lo que se acaba de pedir no se vuelve a ofrecer mientras no contesta el servidor', () => {
  const ids = (state: RunState, asked: UpgradeId): UpgradeId[] => standingOf(state, 1, asked).cards.map(({ id }) => id);
  const waiting = run(5, [], [HardGrain, LongEmber, HeavyPulp]);
  expect(ids(waiting, LongEmber)).toEqual([]);
  expect(standingOf(waiting, 1, LongEmber).waiting).toBe(1);
  // It answers, and there is another choice.
  expect(ids(run(5, [LongEmber], [HardGrain, HeavyPulp]), LongEmber)).toEqual([HardGrain, HeavyPulp]);
});

it('la savia de cualquier planta despierta sube y acaba en el corazón, y quien no da savia no la suelta', () => {
  for (const [name, kind] of Object.entries(EnemyKind)) {
    const thrown: { x: number; y: number; vx: number; vy: number; g: number; life: number }[] = [];
    const fx = {
      add: (clip: string, x: number, y: number, how: object) => {
        if (clip === 'sap.drop') thrown.push({ x, y, ...how } as (typeof thrown)[number]);
      },
      puff() {},
      flash() {},
      jolt() {},
    } as unknown as Fx;
    ENEMY_CARDS[kind].death.show?.(fx, 120, 60, kind);
    expect([name, thrown.length > 0]).toEqual([name, ENEMIES[kind].family === 'awakened']);
    for (const { x, y, vx, vy, g, life } of thrown) {
      expect(vy).toBeLessThan(-y / life);
      expect(x + vx * life).toBeCloseTo(0);
      expect(y + vy * life + (g * life ** 2) / 2).toBeCloseTo(0);
    }
  }
});

it('la bomba que llega más lejos se ve más ancha', () => {
  const { clip } = cardOf({ type: Ev.Boom, x: 0, y: 0, a: 0, target: 0 }) as { clip: (a: number) => string };
  const further = Math.round(computeStats([HeavyPulp]).bombRadius - BOMB.radius);
  expect([clip(0), clip(further)]).toEqual(['bomb.boom', 'blast.wide']);
});

it('cada dibujo de la página borra el de antes, y el nuevo tiene el sitio que se pide', () => {
  const done: string[] = [];
  const canvas = (): object => ({
    width: 300,
    height: 150,
    getContext() {
      const { width, height } = this as { width: number; height: number };
      return {
        clearRect: () => void done.push('clear'),
        drawImage: (_: unknown, x: number, y: number) => void done.push(`${width}x${height} at ${x},${y}`),
      };
    },
  });
  vi.stubGlobal('document', { createElement: canvas });
  const icons = new Icons({ image: () => ({ width: 10, height: 13 }) } as unknown as Assets);
  icons.paint(icons.make('upgrade.longEmber', 20), 'upgrade.hardGrain');
  vi.unstubAllGlobals();
  expect(done).toEqual(['clear', '20x20 at 5,3', 'clear', '20x20 at 5,3']);
});
