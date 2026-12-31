import type { BuildingDef } from '../defs.ts';
import { Crop } from '../ids.ts';

/**
 * A crop that was not known, among which the team chooses before it sets out. The beast still carries three: it gives no
 * more life, no more damage and no more food, but another way to play.
 */
export const seedhouse: BuildingDef = {
  name: 'Semillero',
  at: { x: 632, y: 158 },
  walls: { left: 593, right: 670, top: 122, bottom: 144 },
  levels: [{ needs: { [Crop.Corn]: 4, [Crop.Chili]: 3, [Crop.Pumpkin]: 1 }, adds: {}, opens: [Crop.Onion] }],
};
