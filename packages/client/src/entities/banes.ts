import { Boss, type BossKind } from '@ce/shared';
import { RAMPS } from '../art/palette.ts';
import type { Tones } from '../growth/brush.ts';

/** How the life of a boss is seen on the interface. A new one does not compile without its own. */
export interface BaneCard {
  name: string;
  /** What is shouted when it is about to come back over the edge. */
  cry: string;
  /** With that part of its life left it changes, and it shows. The rest of its steps are not marked. */
  marks: readonly number[];
  /** Its bark, the light that runs inside and what its thorns are made of. */
  tones: Tones;
  light: string;
  thorns: Tones;
}

const { basalt, ice, lava, linen, locustWing, snow, straw, tick } = RAMPS;

/** Only what the server says travels to whoever plays: the steps of each one are in its mind, and a test compares them. */
export const BANES: Readonly<Record<BossKind, BaneCard>> = {
  [Boss.NestQueen]: {
    name: 'Reina del nido',
    cry: '¡La Reina!',
    marks: [0.78, 0.42],
    tones: tick,
    light: locustWing[2],
    thorns: linen.slice(1),
  },
  [Boss.EmberColossus]: {
    name: 'El Rescoldo',
    cry: '¡El Rescoldo!',
    marks: [0.79, 0.4],
    tones: lava.slice(0, 4),
    light: lava[4],
    thorns: basalt.slice(1),
  },
  [Boss.WhiteHunger]: {
    name: 'El Hambre Blanca',
    cry: '¡El Hambre!',
    marks: [0.69, 0.35],
    tones: ice.slice(0, 4),
    light: ice[4],
    thorns: [snow[0], snow[1], snow[3], snow[4]],
  },
  [Boss.LastQueen]: {
    name: 'Reina de la última noche',
    cry: '¡La Reina!',
    marks: [0.75, 0.45],
    tones: [tick[1], locustWing[0], locustWing[1], locustWing[2]],
    light: straw[4],
    thorns: linen.slice(1),
  },
};
