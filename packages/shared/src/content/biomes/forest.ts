import type { BiomeDef } from '../defs.ts';
import { Boss } from '../ids.ts';

/** Where the game is learnt: the others are told by what they change of it. */
export const forest: BiomeDef = { name: 'Bosque', rule: null, boss: Boss.NestQueen, grow: 1, ripe: 1 };
