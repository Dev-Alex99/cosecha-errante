import { describe, expect, it } from 'vitest';
import { Leg, Phase } from '../packages/shared/src/index.ts';
import type { Occasion } from '../packages/client/src/sound/sounds.ts';
import { JOURNEYS, keptIn, mostKept } from './sonidos/kept.ts';

describe.each(JOURNEYS)('in a journey by %i, %i and %i, and in the next one', (...lands) => {
  const all = keptIn(lands);
  const has = (kept: ReadonlySet<Occasion>, ...some: Occasion[]): boolean[] => some.map((one) => kept.has(one));

  it('the sounds of two bosses are never kept at once', () => {
    for (const { kept } of all) expect(has(kept, 'boss', 'ember', 'hunger').filter(Boolean).length).toBeLessThan(2);
  });

  it('by the first dusk after the village nothing is left of it, nor of any boss', () => {
    const dusks = all.filter(({ at }) => at.leg === Leg.Road && !at.night && at.clock > 0.5);
    expect(dusks).toHaveLength(4);
    for (const { kept } of dusks)
      expect(has(kept, 'boss', 'fury', 'return', 'ember', 'hunger', 'village')).toEqual(Array(6).fill(false));
  });

  it('those of the Queen are there each time that she comes, and those of the village, each time that the beast goes down', () => {
    const queens = all.filter(
      ({ at, stretch }) => (stretch === 0 && at.leg === Leg.LastNight) || (at.leg === Leg.Return && at.clock * 45 > 3),
    );
    expect(queens).toHaveLength(5);
    for (const { kept } of queens) expect(has(kept, 'boss', 'fury')).toEqual([true, true]);
    const villages = all.filter(({ at }) => at.leg === Leg.Descent || at.leg === Leg.Village);
    expect(villages).toHaveLength(12);
    for (const { kept } of villages) expect(kept.has('village')).toBe(true);
  });

  it('the false dawn has its own before it comes', () => {
    const before = all.filter(({ at, stretch }) => stretch === 2 && at.leg === Leg.LastNight);
    for (const { kept } of before) expect(kept.has('return')).toBe(true);
  });

  it('starts as it is played', () => expect(all[0].at).toMatchObject({ phase: Phase.Playing, leg: Leg.Road }));
});

it('what is kept at most is what is always there and the worst moment of the rest', () => {
  const files = { synth: 100, boss: 1, fury: 2, return: 4, ember: 20, hunger: 10, village: 5 };
  // The other land and its village.
  expect(mostKept(files)).toBe(125);
  // The Queen, and the village of her pass.
  expect(mostKept({ ...files, boss: 40 })).toBe(147);
});
