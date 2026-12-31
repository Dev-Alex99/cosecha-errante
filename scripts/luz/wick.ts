import { RING } from '../../packages/client/src/art/drawings/wick.ts';
import { hex } from '../../packages/client/src/art/pixels.ts';
import { DANGER } from '../../packages/client/src/render/actors.ts';
import { SIGHT_NAMES, distance, labOf, type Rgb, type Sight } from './color.ts';

const channels = (n: number): Rgb => [n >> 16, (n >> 8) & 255, n & 255];
const ENEMY = Object.values(DANGER).map(channels);
/** How far the ring of a pumpkin of the team is from the lines of an enemy blow: the two colours that are closest. */
export const ringApart = (ring: readonly string[] = Object.values(RING)): Record<Sight, number> =>
  Object.fromEntries(
    SIGHT_NAMES.map((sight) => [
      sight,
      Math.min(
        ...ring.flatMap((ours) =>
          ENEMY.map((theirs) => distance(labOf(hex(ours) as unknown as Rgb, sight), labOf(theirs, sight))),
        ),
      ),
    ]),
  ) as Record<Sight, number>;
