import { Growth, lineThrough } from './brush.ts';
import { downTheEdge, rootFromTheHeart, trunkOf, type Room } from './menu.ts';
import { BARK, PINK, VINE } from './pieces.ts';

/** Two leaves at the end of a root. */
const sprout = (growth: Growth, x: number, y: number, at: number): Growth =>
  growth.leaf(x, y, -1, 9, VINE, [at, at + 0.1]).leaf(x, y, 0.35, 8, VINE, [at + 0.05, at + 0.15]);

/** Out of the heart. Where there is no room to come down past what is written, it ends over it. */
export function trunkOverWords(room: Room): Growth {
  const { width, height, heart, edge, clear } = room;
  if (Math.max(width * 0.42, clear + 14) <= heart.x - 40) return trunkOf(room, rootFromTheHeart(room));
  const [x, y] = [clear + 8, edge.y - 6];
  const way = lineThrough([[x, y], [clear - 12, edge.y], [clear * 0.7, edge.y - 2], ...downTheEdge(edge, height)]);
  return sprout(trunkOf(room, way, 46), x, y, 0);
}

/**
 * Over a game, where the beast may be anywhere: out of the edge of the window, and no farther than what hangs from it. A
 * branch of it goes under the name.
 */
export function trunkFromTheEdge(room: Room): Growth {
  const { width, height, edge, buds, clear } = room;
  const ends = Math.max(edge.y + 60, ...buds.map(({ y }) => y)) + 12;
  const way = lineThrough([
    [-8, edge.y - 16],
    [edge.x * 0.45, edge.y - 9],
    [edge.x - 3, edge.y + 4],
    [edge.x, edge.y + 24],
    [edge.x + 1, (edge.y + ends) / 2],
    [edge.x - 1, ends],
  ]);
  const [x, y] = [clear * 0.62, edge.y - 7];
  const branch = lineThrough([
    [edge.x - 6, edge.y],
    [edge.x + 22, edge.y - 4],
    [clear * 0.42, edge.y],
    [x, y],
  ]);
  const under = new Growth(width, height).root({ line: branch, wide: [5, 0.8], tones: BARK, span: [0.2, 0.7] });
  const trunk = trunkOf(room, way, 0, under);
  const [fx, fy] = branch[Math.floor(branch.length * 0.55)];
  trunk.leaf(fx - 14, fy - 2, -0.7, 9, VINE, [0.45, 0.55]);
  trunk.flower(fx, fy, 5, { petals: 5, tones: PINK, heart: PINK[3], span: [0.55, 0.7] });
  return sprout(trunk, x, y, 0.7);
}
