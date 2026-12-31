import { CROPS, Crop, type CropDef, type CropKind } from '../src/index.ts';

/** One more crop than those of the game, for as long as `play` lasts. It is chilli with another name, and its awakened plant too. */
export function withFourth<T>(play: (fourth: CropKind) => T): T {
  const fourth = CROPS.length,
    all = CROPS as CropDef[];
  all.push({ ...CROPS[Crop.Chili], name: 'Prueba', start: 2, looted: false });
  try {
    return play(fourth as CropKind);
  } finally {
    all.length = fourth;
  }
}
