import type { UpgradeDef } from '../defs.ts';

/** Only for the tests: no game offers it. It changes something that moves the player and something that counts ticks. */
export const trial: UpgradeDef = { name: 'Prueba', family: 'weapon', stats: { speed: 1.15, fireCooldown: 0.7 } };
