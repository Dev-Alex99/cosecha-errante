import { beforeEach, expect, it, vi } from 'vitest';
import { Crop, PLOTS, PLOTS_OPEN, Stage, World, decodeSnapshot, encodeSnapshot } from '@ce/shared';
import { onlyKnown } from '../src/known.ts';
import { table } from './table.ts';

beforeEach(() => {
  vi.stubGlobal('document', { hidden: false });
});

it('otra travesía con menos gente solo enseña los bancales de quienes la juegan', () => {
  const { host, game, drawn, deliver } = table();
  game.welcome(0, 2);
  deliver(30);
  expect(drawn.at(-1)!.plots).toHaveLength(PLOTS_OPEN[1]);
  host.leave(1);
  host.world.hurtBeast(9999);
  deliver(12);
  host.command(0, { t: 'restart' });
  deliver(30);
  expect(drawn.at(-1)!.plots).toHaveLength(PLOTS_OPEN[0]);
});

it('no pinta más parcelas de las que tienen sitio', () => {
  const s = decodeSnapshot(encodeSnapshot(new World(1)));
  const extra = { stage: Stage.Ripe, crop: Crop.Corn, progress: 0 };
  while (s.plots.length <= PLOTS.length) s.plots.push(extra);
  expect(onlyKnown(s).plots).toHaveLength(PLOTS.length);
});
