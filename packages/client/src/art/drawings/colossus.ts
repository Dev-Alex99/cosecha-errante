import type { EntityDrawing } from '../drawing.ts';
import { FEET, SHEET, belly, hanging, mound, scar, shell, slope } from '../entrance/shell.ts';

// The beast from beside it, and the hill that it was. Only the scene that opens the game shows it.

const still = { ticks: 1, loop: true, outline: false } as const;

export default {
  pack: 'entrance',
  size: SHEET,
  feet: FEET,
  clips: {
    shell: { ...still, body: shell() },
    belly: { ...still, body: belly() },
    /** The roots that held it to the ground. */
    roots: { ...still, body: hanging() },
    slope: { ...still, body: slope() },
    scar: { ...still, body: scar() },
    mound: { ...still, body: mound() },
  },
} satisfies EntityDrawing;
