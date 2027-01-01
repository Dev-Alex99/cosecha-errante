import { RAMPS } from '../palette.ts';
import { PLACE, clip } from './beast.ts';
// What the head does after each of the two: its teeth are on edge, and the wind that a dish of beans leaves.
export default { pack: 'start', ...PLACE, clips: {
  turnip: clip([{ dx: 1, dy: -2, lid: 0, look: [-0.6, 0.3], open: 7 }, { dx: 5, dy: 2, lid: 1, crumbs: 0.3, meal: RAMPS.linen, open: 2 }, { dx: -5, dy: -3, lid: 0.72, smile: 0.35, look: [-1, 0], open: 5 }, { dx: -3, dy: -1, lid: 0.72, smile: 0.35, look: [1, 0], open: 5 }], { ticks: 5 }),
  bean: clip([{ dx: 1, dy: -2, lid: 0, look: [-0.6, 0.3], open: 7 }, { dx: 4, dy: 2, lid: 1, crumbs: 0.3, meal: RAMPS.linen, open: 2 }, { dx: -7, dy: -6, lid: 0, look: [0, -1], open: 0 }, { dx: 8, dy: 2, lid: 1, open: 14 }], { ticks: 6 }),
} };
