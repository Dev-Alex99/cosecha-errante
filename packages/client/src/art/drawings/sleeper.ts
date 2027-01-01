import type { EntityDrawing } from '../drawing.ts';
import { AT, SLEEPER, fireBeast, iceBeast, woodBeast } from '../entrance/lands.ts';

// Those that stayed on the way.

const still = { ticks: 1, loop: true } as const;
export default {
  pack: 'vistas',
  size: SLEEPER,
  feet: AT,
  clips: {
    wood: { ...still, body: woodBeast(true) },
    fire: { ...still, body: fireBeast() },
    ice: { ...still, body: iceBeast() },
  },
} satisfies EntityDrawing;
