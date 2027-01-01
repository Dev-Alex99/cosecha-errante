import { Guest, type FeatId, type GuestId } from '@ce/shared';
import type { Assets, ClipName } from './art/atlas.ts';
import type { LayerName } from './art/drawing.ts';
import { PLAYER_COLORS } from './art/drawings.ts';
import type { Worn } from './entities/worn.ts';

/** A pixel of somebody, from their feet. */
export type Face = readonly { x: number; y: number; color: string }[];
/** What they have on. */
export interface Dress {
  guest: GuestId;
  hat: FeatId | null;
}
export const PLAIN: Dress = { guest: Guest.Usual, hat: null };

const SOMEBODY: ClipName = 'player.restFront';
const LAYERS: readonly LayerName[] = ['legs', 'body', 'team', 'mark', 'glow'];
/** From the back to the front. That of whoever wears it goes between the first ones and the others. */
const ORDER: readonly Worn['at'][] = ['back', 'hip', 'chest', 'hat'];
const hex = (n: number): string => Math.round(n).toString(16).padStart(2, '0');

/**
 * That player from the front, as they stand on the shell, with that on them. `isWhole`: false while some of it is still on
 * its way. `shadow`: the colour of a hat that is not theirs yet, of which only the shape is seen.
 */
export function faceOf(
  assets: Pick<Assets, 'stamps'>,
  id: number,
  worn: readonly Worn[] = [],
  shadow?: string,
): { face: Face; isWhole: boolean } {
  const face: { x: number; y: number; color: string }[] = [],
    tint = [1, 3, 5].map((i) => Number.parseInt(PLAYER_COLORS[id].slice(i, i + 2), 16) / 255);
  const pieces = ORDER.map((at) =>
    worn.filter((one) => one.at === at).map(({ clip }) => ({ name: clip.front ?? clip.clip, isHat: at === 'hat' })),
  );
  let isWhole = true;
  for (const { name, isHat } of [...pieces[0], { name: SOMEBODY, isHat: false }, ...pieces.slice(1).flat()])
    for (const layer of LAYERS) {
      const [stamp] = assets.stamps(name, layer);
      if (!stamp) {
        isWhole &&= layer !== 'body';
        continue;
      }
      const { picture, left, top } = stamp;
      for (let i = 0; i < picture.data.length; i += 4) {
        if (picture.data[i + 3] < 128) continue;
        const [r, g, b] = [0, 1, 2].map((c) => hex(picture.data[i + c] * (layer === 'team' ? tint[c] : 1)));
        face.push({
          x: Math.round(left) + ((i / 4) % picture.width),
          y: Math.round(top) + Math.floor(i / 4 / picture.width),
          color: isHat && shadow ? shadow : `#${r}${g}${b}`,
        });
      }
    }
  return { face, isWhole };
}
