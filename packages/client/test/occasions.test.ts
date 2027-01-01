import { describe, expect, it } from 'vitest';
import { BEAST, BIOMES, Biome, Leg, Phase, type BiomeId, type Snapshot } from '@ce/shared';
import { occasionsOf, turned } from '../src/sound/occasions.ts';

const CALM: Pick<Snapshot, 'phase' | 'night' | 'clock' | 'day' | 'beastHp' | 'food' | 'leg'> = {
  phase: Phase.Playing,
  night: false,
  clock: 0,
  day: 1,
  beastHp: BEAST.hp,
  food: BEAST.foodStart,
  leg: Leg.Road,
};
/** That of the turnip is always there, and holds nothing for whoever does not carry it. */
const needed = (...asked: Parameters<typeof occasionsOf>): string[] => {
  const all = occasionsOf(...asked);
  expect(all[2]).toBe('turnip');
  return all.toSpliced(2, 1);
};
const at = (change: Partial<Snapshot>, here: BiomeId = Biome.Forest): string[] =>
  needed({ ...CALM, ...change } as Snapshot, BIOMES[here].boss);

describe('qué sonidos hacen falta en cada momento', () => {
  it('en la sala y al empezar, los de la partida y los del día', () => {
    expect(at({ phase: Phase.Lobby })).toEqual(['menu', 'game', 'day']);
    expect(at({})).toEqual(['menu', 'game', 'day']);
    expect(at({ clock: 0.5 })).toEqual(['menu', 'game', 'day']);
  });

  it('a mitad del día, también los de la noche; a mitad de la noche, los del día', () => {
    expect(at({ clock: 0.6 })).toEqual(['menu', 'game', 'day', 'night']);
    expect(at({ night: true, clock: 0.5 })).toEqual(['menu', 'game', 'night']);
    expect(at({ night: true, clock: 0.6 })).toEqual(['menu', 'game', 'night', 'day']);
  });

  it.each([
    ['la bestia está herida', { beastHp: BEAST.hp * 0.89 }],
    ['le queda poca comida', { food: 29 }],
  ])('los del final, antes que la música, cuando %s', (_, change) => {
    expect(at(change)).toEqual(['menu', 'game', 'end', 'day']);
    expect(at({ ...change, night: true })).toEqual(['menu', 'game', 'end', 'night']);
  });

  it('en el paso, los del final y los del jefe', () => {
    for (const leg of [Leg.Pass, Leg.LastNight])
      expect(at({ leg })).toEqual(['menu', 'game', 'end', 'boss', 'fury', 'day']);
  });

  it('los de la Reina también en el último paso, sea cual sea, porque allí vuelve', () => {
    const last = needed({ ...CALM, leg: Leg.Pass } as Snapshot, BIOMES[Biome.Volcano].boss, true);
    expect(last).toEqual(['menu', 'game', 'end', 'boss', 'fury', 'ember', 'day']);
  });

  it('camino del pueblo y en él, los suyos, y ya no los del jefe, que no vuelve hasta el paso siguiente', () => {
    for (const here of [Biome.Forest, Biome.Volcano, Biome.Ice])
      for (const leg of [Leg.Descent, Leg.Village])
        expect(at({ leg }, here)).toEqual(['menu', 'game', 'end', 'village', 'day']);
  });

  it('solo los del jefe de ese bioma, y ninguno donde no viene nadie', () => {
    expect(at({ leg: Leg.Pass }, Biome.Volcano)).toEqual(['menu', 'game', 'end', 'ember', 'day']);
    expect(at({ leg: Leg.Pass }, Biome.Ice)).toEqual(['menu', 'game', 'end', 'hunger', 'day']);
    expect(at({}, Biome.Volcano)).toEqual(['menu', 'game', 'day']);
  });

  it('cuando vuelve la Reina suenan los suyos, y los del jefe al que ya han vencido no', () => {
    for (const here of [Biome.Volcano, Biome.Ice]) {
      const returns = needed({ ...CALM, night: true, leg: Leg.Return } as Snapshot, BIOMES[here].boss, true);
      expect(returns).toEqual(['menu', 'game', 'end', 'boss', 'fury', 'night']);
    }
  });

  it('justo antes de eso, todavía no', () => {
    expect(at({ beastHp: BEAST.hp * 0.9, food: 30 })).not.toContain('end');
  });

  it('cuando la travesía acaba de noche suena la calma, y es la que hace falta', () => {
    const lost = { phase: Phase.Lost, night: true, clock: 0.6, beastHp: 0 };
    expect(at(lost)).toEqual(['menu', 'game', 'end', 'day']);
  });

  it('el momento cambia al mediodía, al anochecer, a medianoche y al amanecer, y en ningún otro', () => {
    const parts = [
      { clock: 0 },
      { clock: 0.5 },
      { clock: 0.6 },
      { clock: 1 },
      { night: true, clock: 0 },
      { night: true, clock: 0.5 },
      { night: true, clock: 0.6 },
      { night: true, clock: 1 },
      { clock: 0, day: 2 },
    ].map((change) => ({ ...CALM, ...change }) as Snapshot);
    expect(parts.slice(1).map((part, i) => turned(parts[i], part))).toEqual([
      false,
      true,
      false,
      true,
      false,
      true,
      false,
      true,
    ]);
    // It dawned while nobody looked.
    expect(turned(parts[6], parts[2])).toBe(true);
  });
});
