import { catches } from '../catching.ts';
import { CRAFTED } from '../entities/crafted-shots.ts';
import { EMBERS, embersOf, glowOf } from '../entities/ember.ts';

export { Brambles } from '../render/brambles.ts';
export { Savour } from '../render/savour.ts';
/** Of the shots of the workshop. */
export const cards = CRAFTED;
/** How slow fire is seen. Until it is here, as the usual one. */
export const slowFire = { ...EMBERS, clipOf: embersOf, sizeOf: glowOf, catches };
