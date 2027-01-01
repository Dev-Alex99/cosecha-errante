import type { FeatId } from '@ce/shared';
import { HATS } from '../entities/worn.ts';
import { Growth, lineThrough } from './brush.ts';
import { trunkOf, type Room } from './menu.ts';
import { BARK, VINE } from './pieces.ts';

// What grows around the page of who each one is: see who.ts.

/** Of each thing that hangs from the branch. */
export const HUNG = { width: 32, height: 31 } as const;

/** One that the group has not won yet. */
export function budOf(hat: FeatId): Growth {
  const growth = new Growth(HUNG.width, HUNG.height),
    x = HUNG.width / 2 - 0.5,
    y = 18;
  growth.root({
    line: lineThrough([
      [x + 1, 0],
      [x - 1, 5],
      [x, y - 5],
    ]),
    wide: [1.2, 0.9],
    tones: VINE,
  });
  growth.leaf(x, y + 7, -Math.PI / 2, 14, HATS[hat].tones);
  return growth.leaf(x - 1, y - 6, 2, 9, VINE).leaf(x + 1, y - 6, 1.1, 9, VINE);
}

/** Down the edge of the window, with a branch, if `hangs`, for the hats to hang from. */
export function trunkOfWho(room: Room, hangs: { y: number; ends: number } | null): Growth {
  const { width, height, edge } = room;
  const under = new Growth(width, height);
  if (hangs) {
    const { y, ends } = hangs,
      long = ends - edge.x;
    const line = lineThrough([
      [edge.x, y + 26],
      [edge.x + long * 0.1, y + 12],
      [edge.x + long * 0.24, y + 1],
      [edge.x + long * 0.5, y + 2],
      [edge.x + long * 0.75, y - 1],
      [ends, y + 1],
    ]);
    under.root({ line, wide: [4, 1], tones: BARK, span: [0.45, 0.85] });
    under.leaf(ends, y + 1, -0.9, 9, VINE, [0.85, 0.95]).leaf(ends, y + 1, 0.3, 8, VINE, [0.9, 1]);
  }
  const way = lineThrough([
    [edge.x + 4, -10],
    [edge.x + 1, edge.y * 0.5],
    [edge.x - 1, edge.y + 20],
    [edge.x, height * 0.7],
    [edge.x + 2, height + 8],
  ]);
  return trunkOf(room, way, 0, under);
}
