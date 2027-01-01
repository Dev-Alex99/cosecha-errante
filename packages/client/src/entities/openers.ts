import { CROPS, Crop, type CropKind, type Seeds } from '@ce/shared';

/** What opens a nest and cuts the breath of the White Hunger short. Corn, stones and tears do nothing to them. */
export const OPENERS: readonly CropKind[] = [Crop.Chili, Crop.Pumpkin];

/** Of those, the ones that the beast carries, as they are said: "chile o calabaza". At most one of them stays at home. */
export const openersOf = (seeds: Seeds): string =>
  OPENERS.filter((crop) => seeds.includes(crop))
    .map((crop) => CROPS[crop].name.toLowerCase())
    .join(' o ');
