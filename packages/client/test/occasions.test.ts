import { describe, expect, it } from 'vitest';
import { BEAST, BIOMES, Biome, Boss, Leg, NIGHT_TICKS, Phase, sec, type BiomeId, type Snapshot } from '@ce/shared';
import { occasionsOf, overOf, turned } from '../src/sound/occasions.ts';

const CALM: Pick<Snapshot, 'phase' | 'night' | 'clock' | 'day' | 'beastHp' | 'food' | 'leg'> = {
  phase: Phase.Playing,
  night: false,
  clock: 0,
  day: 1,
  beastHp: BEAST.hp,
  food: BEAST.foodStart,
  leg: Leg.Road,
};
const at = (change: Partial<Snapshot>, here: BiomeId = Biome.Forest): string[] =>
  occasionsOf({ ...CALM, ...change } as Snapshot, BIOMES[here].boss);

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
    expect(at(change)).toEqual(['menu', 'hill', 'game', 'end', 'day']);
    expect(at({ ...change, night: true })).toEqual(['menu', 'hill', 'game', 'end', 'night']);
  });

  it('en el paso, los del final y los del jefe', () => {
    for (const leg of [Leg.Pass, Leg.LastNight])
      expect(at({ leg })).toEqual(['menu', 'hill', 'game', 'end', 'boss', 'fury', 'day']);
  });

  it('en el último paso, sea cual sea, también los del amanecer que no lo es', () => {
    const last = occasionsOf({ ...CALM, leg: Leg.Pass } as Snapshot, BIOMES[Biome.Volcano].boss, true);
    expect(last).toEqual(['menu', 'hill', 'game', 'end', 'return', 'ember', 'day']);
    expect(occasionsOf(CALM as Snapshot, BIOMES[Biome.Volcano].boss, true)).toEqual(['menu', 'game', 'day']);
  });

  it('camino del pueblo y en él, los suyos, y ya no los del jefe, que no vuelve hasta el paso siguiente', () => {
    for (const here of [Biome.Forest, Biome.Volcano, Biome.Ice])
      for (const leg of [Leg.Descent, Leg.Village])
        expect(at({ leg }, here)).toEqual(['menu', 'hill', 'game', 'end', 'village', 'day']);
  });

  it('solo los del jefe de ese bioma, y ninguno donde no viene nadie', () => {
    expect(at({ leg: Leg.Pass }, Biome.Volcano)).toEqual(['menu', 'hill', 'game', 'end', 'ember', 'day']);
    expect(at({ leg: Leg.Pass }, Biome.Ice)).toEqual(['menu', 'hill', 'game', 'end', 'hunger', 'day']);
    expect(at({}, Biome.Volcano)).toEqual(['menu', 'game', 'day']);
  });

  it('en el falso amanecer, los del jefe vencido hasta que ha acabado de caer, y después los de la Reina, hasta el final', () => {
    for (const [here, his] of [
      [Biome.Volcano, 'ember'],
      [Biome.Ice, 'hunger'],
    ] as const) {
      const returns = (seconds: number, phase: Snapshot['phase'] = Phase.Playing): string[][] => {
        const s = { ...CALM, phase, night: true, leg: Leg.Return, clock: sec(seconds) / NIGHT_TICKS } as Snapshot;
        return [occasionsOf(s, BIOMES[here].boss, true), overOf(s, BIOMES[here].boss, true)];
      };
      expect(returns(0.5)[0]).toEqual(['menu', 'hill', 'game', 'end', 'return', his, 'night']);
      expect(returns(0.5)[1]).not.toContain(his);
      // She climbs at 3.8 s.
      expect(returns(1.5)[0]).toEqual(['menu', 'hill', 'game', 'end', 'boss', 'fury', 'return', 'night']);
      expect(returns(1.5)[1]).toContain(his);
      // She falls with the last dawn, which is when the clock starts again.
      expect(returns(0, Phase.Won)[0]).toEqual(expect.arrayContaining(['boss', 'fury']));
      expect(returns(0, Phase.Won)[1]).not.toContain('boss');
    }
  });

  it('bajando al pueblo y recién salidos de él no se suelta nada, que aún puede estar sonando', () => {
    const over = (change: Partial<Snapshot>): string[] => overOf({ ...CALM, ...change } as Snapshot, Boss.NestQueen);
    expect(over({ leg: Leg.Descent, clock: 0.9 })).toEqual([]);
    expect(over({ leg: Leg.Village })).toEqual(['boss', 'fury', 'return', 'ember', 'hunger']);
    expect(over({ clock: 0.4 })).toEqual([]);
    for (const later of [{ clock: 0.6 }, { night: true, clock: 0.1 }])
      expect(over(later)).toEqual(['boss', 'fury', 'return', 'ember', 'hunger', 'village']);
  });

  it('justo antes de eso, todavía no', () => {
    expect(at({ beastHp: BEAST.hp * 0.9, food: 30 })).not.toContain('end');
  });

  it('cuando la travesía acaba de noche suena la calma, y es la que hace falta', () => {
    const lost = { phase: Phase.Lost, night: true, clock: 0.6, beastHp: 0 };
    expect(at(lost)).toEqual(['menu', 'hill', 'game', 'end', 'day']);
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
