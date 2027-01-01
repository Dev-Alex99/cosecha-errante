import { Building, Feat, Guest, RUINS, type FeatId, type GuestId, type RunState } from '@ce/shared';
import { describe, expect, it } from 'vitest';
import type { ClipName } from '../src/art/atlas.ts';
import type { LayerName } from '../src/art/drawing.ts';
import { HATS, wornBy } from '../src/entities/worn.ts';
import { faceOf } from '../src/face.ts';
import { HUNG, budOf } from '../src/growth/hats.ts';
import { HAT_ASKS, TOLD, goesAs } from '../src/who-texts.ts';
import { choicesOf } from '../src/who.ts';

const village = (level: number, ...feats: FeatId[]): RunState['village'] => ({
  ...RUINS,
  works: { [Building.Inn]: { level, given: [], relic: false } },
  feats,
});
const runOf = (of: RunState['village'], ...guests: GuestId[]): RunState =>
  ({
    village: of,
    resumes: false,
    players: guests.map((guest, id) => ({ id, guest, hat: null })),
  }) as unknown as RunState;
const roster = ['Ana', 'Bea', 'Ciro'].map((name, id) => ({ id, name, online: true }));

describe('quién es cada uno', () => {
  it('se elige donde la posada está en pie, y no antes de tener sitio', () => {
    expect(choicesOf(runOf(RUINS, Guest.Usual), 0, roster)).toBeNull();
    expect(choicesOf(runOf(village(1), Guest.Usual), -1, roster)).toBeNull();
    const first = choicesOf(runOf(village(1), Guest.Usual), 0, roster)!;
    expect(first.guests.map(({ guest }) => guest)).toEqual([Guest.Usual, Guest.Singer, Guest.Muleteer]);
    expect(first.hats).toEqual([]);
    const second = choicesOf(runOf(village(2), Guest.Usual), 0, roster)!;
    expect(second.guests.map(({ guest }) => guest)).toEqual(Object.values(Guest));
  });

  it('dice quién más va como cada uno, aunque sea el mismo, y no a mí', () => {
    const { guests } = choicesOf(runOf(village(2), Guest.Singer, Guest.Singer, Guest.Muleteer), 0, roster)!;
    expect(guests.map(({ others }) => others)).toEqual(['', 'Bea', 'Ciro', '', '']);
  });

  it('un viaje empezado sigue con quien salió, pero el sombrero se cambia cuando sea', () => {
    const run = { ...runOf(village(2, Feat.Ember), Guest.Singer), resumes: true };
    const { guests, hats } = choicesOf(run, 0, roster)!;
    expect(guests.filter(({ isFree }) => isFree).map(({ guest }) => guest)).toEqual([Guest.Singer]);
    expect(hats.filter(({ isWon }) => isWon).map(({ hat }) => hat)).toEqual([null, Feat.Ember]);
  });

  it('están los ocho sombreros, también los que faltan por ganar, y el de siempre el primero', () => {
    const { hats } = choicesOf(runOf(village(2, Feat.Queen), Guest.Usual), 0, roster)!;
    expect(hats.map(({ hat }) => hat)).toEqual([null, ...Object.values(Feat)]);
    expect(hats.filter(({ isWon }) => isWon)).toHaveLength(2);
  });

  it('la frase de la sala nombra a cada uno dentro de una línea', () => {
    expect(Object.values(Guest).map(goesAs)).toEqual([
      'Vas como siempre',
      'Vas como la cantora',
      'Vas como el arriero',
      'Vas como el cabrero',
      'Vas como la golosa',
    ]);
  });

  it('todos menos el de siempre dan algo y quitan algo, y cada sombrero dice qué pide', () => {
    expect(Object.values(Guest).filter((guest) => TOLD[guest].takes === '')).toEqual([]);
    expect(Object.values(Guest).filter((guest) => TOLD[guest].gives === '')).toEqual([Guest.Usual]);
    expect(new Set(Object.values(HAT_ASKS)).size).toBe(8);
  });
});

describe('cómo se le ve', () => {
  const dot = (x: number, y: number, grey: number) => ({
    left: x,
    top: y,
    picture: { width: 1, height: 1, data: new Uint8ClampedArray([grey, grey, grey, 255]) },
  });
  /** One pixel for each thing, each in a row of its own. */
  const assets = (rows: Partial<Record<ClipName, number>>) =>
    ({
      stamps: (clip: ClipName, layer: LayerName) =>
        rows[clip] === undefined || (layer !== 'body' && layer !== 'team')
          ? []
          : [layer === 'body' ? dot(0, rows[clip], 100) : dot(1, rows[clip], 255)],
    }) as unknown as Parameters<typeof faceOf>[0];
  const SOMEBODY = { 'player.restFront': -5 } as const;
  const hatOf = (hat: FeatId): ClipName => HATS[hat].clip.front ?? HATS[hat].clip.clip;

  it('lo de la espalda va detrás, lo del pecho y el sombrero, delante, y el equipo, de su color', () => {
    const worn = wornBy({ guest: Guest.Singer, hat: Feat.Queen, upgrades: [] });
    const rows = { ...SOMEBODY, 'guest.guitarFront': -4, 'guest.bandFront': -6, [hatOf(Feat.Queen)]: -30 };
    const { face, isWhole } = faceOf(assets(rows), 1, worn);
    expect(isWhole).toBe(true);
    expect(face.filter(({ x }) => x === 0).map(({ y }) => y)).toEqual([-4, -5, -6, -30]);
    expect(new Set(face.filter(({ x }) => x === 1).map(({ color }) => color)).size).toBe(1);
    expect(face[1].color).not.toBe('#ffffff');
    expect(face[0].color).toBe('#646464');
  });

  it('mientras falta algún dibujo lo dice, y se ve lo que hay', () => {
    const { face, isWhole } = faceOf(assets(SOMEBODY), 0, wornBy({ guest: Guest.Glutton, hat: null, upgrades: [] }));
    expect([face.length, isWhole]).toEqual([2, false]);
  });

  it('del sombrero que aún no se ha ganado solo se ve la forma', () => {
    const worn = wornBy({ guest: Guest.Usual, hat: Feat.Hunger, upgrades: [] });
    const { face } = faceOf(assets({ ...SOMEBODY, [hatOf(Feat.Hunger)]: -30 }), 0, worn, '#010203');
    expect(face.filter(({ y }) => y === -30).every(({ color }) => color === '#010203')).toBe(true);
    expect(face.filter(({ y }) => y === -5).some(({ color }) => color === '#010203')).toBe(false);
  });

  it('cada capullo enseña la punta de su color y cabe entero', () => {
    const buds = Object.values(Feat).map(budOf);
    expect(new Set(buds.map(({ pixels }) => pixels.join())).size).toBe(8);
    for (const { width, pixels } of buds) {
      const rows = [...pixels.keys()].filter((i) => pixels[i] !== 0);
      expect(rows.every((i) => i % width > 0 && i % width < width - 1)).toBe(true);
      expect(Math.max(...rows)).toBeLessThan((HUNG.height - 1) * width);
    }
  });
});
