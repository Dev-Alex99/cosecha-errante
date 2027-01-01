import { expect, it } from 'vitest';
import type { Manifest, Sound } from '../packages/client/src/sound/sounds.ts';
import { listSet, problemsOf, readManifest } from './sonidos/manifest.ts';
import { HIGH, LOW, SOUND, manifest } from './sonidos/tones.ts';

it('the recorded sounds, if there are any, have everything the manifest says', () => {
  const recorded = readManifest();
  expect(recorded ? problemsOf(recorded, listSet()) : []).toEqual([]);
});

const sizes: Record<string, number> = { low: LOW.bytes.length, high: HIGH.bytes.length };
const disk = new Map([
  ...Object.keys(manifest.files).flatMap((name) =>
    ['webm', 'm4a'].map((ext) => [`${name}.${ext}`, sizes[name] ?? 1] as const),
  ),
  ['manifest.json', 1],
  ['licencias.csv', 1],
]);
const without = (name: string): Map<string, number> => new Map([...disk].filter(([file]) => file !== name));
const loop = manifest.loops.low;
it.each<[string, Partial<Manifest>, Map<string, number>, RegExp]>([
  ['un archivo sin AAC', {}, without('low.m4a'), /falta low\.m4a/],
  ['un archivo sin momento', { files: { ...manifest.files, low: undefined! } }, disk, /low: no dice cuándo/],
  ['un archivo que nadie nombra', {}, new Map([...disk, ['otro.webm', 1]]), /otro\.webm sobra/],
  ['nadie dice de quién son', {}, without('licencias.csv'), /licencias\.csv/],
  ['un sonido que no existe', { sounds: { golpe: SOUND } as Record<string, Sound> }, disk, /golpe: el juego/],
  ['un sonido en otro archivo', { sounds: { hit: { ...SOUND, pack: 'x' } } }, disk, /archivo x/],
  ['un sonido sin tomas', { sounds: { hit: { ...SOUND, takes: [] } } }, disk, /no tiene tomas/],
  [
    'una toma con el principio de otro sonido',
    { sounds: { victory: { ...SOUND, takes: [[4, 1]] }, defeat: { ...SOUND, takes: [[4, 3]] } } },
    disk,
    /victory: su toma 1 pisa la 1 de defeat/,
  ],
  [
    'una toma que se mete en la siguiente',
    {
      sounds: {
        hit: {
          ...SOUND,
          takes: [
            [0, 0.51],
            [0.5, 0.5],
          ],
        },
      },
    },
    disk,
    /hit: su toma 1 pisa la 2 de hit/,
  ],
  ['un bucle sin archivo', { loops: { otro: loop } }, disk, /otro: el archivo/],
  [
    'una parte de un bucle sin nada antes',
    { loops: { low: { ...loop, parts: { ...loop.parts, m4a: LOW.parts.map(([bytes]) => [bytes, 0]) } } } },
    disk,
    /low\.m4a: una parte no trae/,
  ],
  ['un bucle con otro archivo', {}, new Map([...disk, ['low.webm', 7]]), /low\.webm: sus partes/],
  ['un bucle que pierde el pulso', { loops: { low: { ...loop, beat: 0.3 } } }, disk, /pulsos enteros/],
])('rejects %s', (_, change, files, problem) => {
  const problems = problemsOf({ ...manifest, ...change }, files);
  expect(problems.join('\n')).toMatch(problem);
  expect(problems).toHaveLength(1);
});
it('and nothing in a good one', () => {
  expect(problemsOf(manifest, disk)).toEqual([]);
});
