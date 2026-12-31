import { catches } from '../catching.ts';
import { THE_OAK } from '../entities/oak-stone.ts';
import { EMBERS, embersOf, glowOf } from '../entities/ember.ts';

export { Gear } from '../render/gear.ts';
/** Of the shots of the workshop. */
export const cards = THE_OAK;
/** How slow fire is seen. Until it is here, as the usual one. */
export const slowFire = { ...EMBERS, clipOf: embersOf, sizeOf: glowOf, catches };
