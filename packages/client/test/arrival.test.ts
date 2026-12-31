import { expect, it } from 'vitest';
import { Biome, type BiomeId } from '@ce/shared';
import { FRAME, STILL, walking } from './walk.ts';
import type { FrameData } from '../src/render/moment.ts';

const { Forest, Volcano, Ice } = Biome;
const DT = 1 / 30;

/** The menu for a while, and then a game. `ready`: the lands whose pictures have arrived. */
function entering(ready: BiomeId[]) {
  const { scene, scenery } = walking((biome) => ready.includes(biome));
  /** `rests`: the beast lies at a village. */
  const frame = (biome: BiomeId | null, { rests = false, anew = false } = {}) => {
    scene.time += DT;
    const f = biome === null ? null : ({ biome, ...STILL } as unknown as FrameData);
    scenery.draw(rests ? 0 : DT, f, rests ? 0 : 1, anew, FRAME, Infinity);
    const { crossing } = scenery.lands!;
    return { land: crossing.behind, says: scenery.begins, crosses: scenery.crosses, dark: scenery.dark };
  };
  const frames = (seconds: number, biome: BiomeId | null, how = {}) =>
    Array.from({ length: Math.round(seconds / DT) }, () => frame(biome, how));
  frames(20, null);
  return { frame, frames };
}

it.each([Volcano, Ice])(
  'del menú a una partida que va por la tierra %i: sin frontera, sin anuncio y a oscuras',
  (land) => {
    const ready: BiomeId[] = [Forest];
    const { frame, frames } = entering(ready);
    expect(frame(land, { anew: true }).land).toBe(Forest);
    const before = frames(0.6, land);
    ready.push(land);
    const all = [...before, ...frames(3, land)];
    expect(all.filter(({ says, crosses }) => says || crosses)).toEqual([]);
    // The forest is only seen while it gets dark.
    const seen = all.filter(({ land: at, dark }) => at === Forest && dark < 1);
    expect(seen.length * DT).toBeLessThan(0.3);
    // It changes with nothing on the screen, and then it is seen little by little.
    const first = all.find(({ land: at }) => at === land)!;
    expect(first.dark).toBe(1);
    expect(all.some(({ dark }) => dark > 0.3 && dark < 0.7)).toBe(true);
    expect(all.at(-1)).toMatchObject({ land, dark: 0 });
  },
);

it('también con la bestia tumbada en el pueblo, donde sigue un viaje guardado', () => {
  const { frames } = entering([Forest, Volcano]);
  expect(frames(2, Volcano, { rests: true }).at(-1)).toMatchObject({ land: Volcano, dark: 0 });
});

it('si los dibujos no llegan, nadie se queda a oscuras: hay pradera, y la tierra entra deprisa al llegar', () => {
  const ready: BiomeId[] = [Forest];
  const { frames } = entering(ready);
  expect(frames(2.2, Ice).at(-1)).toMatchObject({ land: null, dark: 0 });
  ready.push(Ice);
  const all = frames(5, Ice);
  expect(all.some(({ says }) => says)).toBe(false);
  expect(all.at(-1)).toMatchObject({ land: Ice, crosses: false });
});

it('a una partida en el bosque se entra sin que cambie nada, y después cada tierra se cruza y se anuncia', () => {
  const { frames } = entering([Forest, Volcano]);
  expect(frames(2, Forest).every(({ land, dark, says }) => land === Forest && dark === 0 && !says)).toBe(true);
  const next = frames(1, Volcano);
  expect(next[0]).toMatchObject({ says: true, crosses: true, dark: 0 });
});

it('si la tierra que gana en el último momento aún no ha llegado, entra a oscuras al llegar, sin cruzarla despacio', () => {
  const ready: BiomeId[] = [Forest];
  const { frames } = entering(ready);
  frames(2, Forest);
  // Until then there is the valley, with light.
  const waits = frames(6, Volcano);
  expect(waits.every(({ land, dark }) => land === Forest && dark === 0)).toBe(true);
  ready.push(Volcano);
  const all = frames(1, Volcano);
  expect(all.some(({ crosses, says }) => crosses || says)).toBe(false);
  expect(all.find(({ land }) => land === Volcano)!.dark).toBe(1);
  expect(all.at(-1)).toMatchObject({ land: Volcano, dark: 0 });
  // The one after that is crossed as always.
  ready.push(Ice);
  expect(frames(1, Ice)[0]).toMatchObject({ says: true, crosses: true, dark: 0 });
});
