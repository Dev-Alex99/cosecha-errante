import { beforeEach, expect, it, vi } from 'vitest';
import { DAY_TICKS, NIGHT_TICKS, type Snapshot } from '@ce/shared';
import { table } from './table.ts';

/** Ticks of the snapshots that said which sounds are needed. */
const prepared = vi.hoisted((): number[] => []);
vi.mock('../src/sound/audio.ts', async (original) => ({
  ...(await original<typeof import('../src/sound/audio.ts')>()),
  prepare: ({ tick }: Snapshot) => void prepared.push(tick),
}));

beforeEach(() => {
  vi.stubGlobal('document', { hidden: false });
});

it('los sonidos se preparan con cada snapshot, también con la pestaña oculta', () => {
  const { host, game, deliver } = table();
  game.welcome(0, 2);
  prepared.length = 0;
  vi.stubGlobal('document', { hidden: true });
  deliver(4);
  expect(prepared).toHaveLength(2);
  expect(prepared.at(-1)).toBe(host.world.tick);
});

it('dice cada cambio de momento una vez, también con la pestaña oculta y con lo que hace falta ya sabido', () => {
  const { host, game, deliver } = table();
  const turns: [boolean, boolean][] = [];
  game.onStep = ({ night, tick }, turned) => {
    if (turned) turns.push([night, prepared.at(-1) === tick]);
  };
  game.welcome(0, 2);
  deliver(4);
  vi.stubGlobal('document', { hidden: true });
  const { world } = host;
  for (const part of [DAY_TICKS / 2, DAY_TICKS, NIGHT_TICKS / 2, NIGHT_TICKS]) {
    world.clock = part - 2;
    deliver(10);
  }
  expect(turns).toEqual([
    [false, true],
    [true, true],
    [true, true],
    [false, true],
  ]);
});
