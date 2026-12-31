import { describe, expect, it } from 'vitest';
import { loudness, truePeak } from './sonidos/measure.ts';
import { BIOME_CARDS } from '../packages/client/src/entities/biomes/index.ts';
import { AIR_RATE, airOf } from '../packages/client/src/sound/airs.ts';
import { fromDb } from '../packages/client/src/sound/sounds.ts';

describe.each(Object.values(BIOME_CARDS))('lo que se oye en $pack', ({ ambience: { air, gain } }) => {
  const wave = airOf(air);

  it('vuelve a empezar sin que se note', () => {
    const jump = (i: number): number => Math.abs(wave[(i + 1) % wave.length] - wave[i]);
    const usual = Array.from({ length: AIR_RATE }, (_, i) => jump(i)).toSorted((a, b) => a - b);
    expect(jump(wave.length - 1)).toBeLessThanOrEqual(usual[Math.floor(usual.length * 0.99)]);
  });

  it('suena como los demás ambientes', () => {
    // The tools measure at 48 kHz.
    const twice = new Float32Array(wave.length * 2).map((_, i) => wave[i >> 1] * fromDb(gain));
    // It is the same on both sides, which is 3 dB more than on one.
    const heard = loudness([twice, twice]);
    expect(heard).toBeGreaterThan(-31.5);
    expect(heard).toBeLessThan(-28.5);
    expect(truePeak([twice])).toBeLessThan(-9);
  });

  it('es siempre lo mismo', () => expect(airOf(air).subarray(0, 999)).toEqual(wave.subarray(0, 999)));
});
