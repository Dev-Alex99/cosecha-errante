import type { EntityDrawing } from '../drawing.ts';
import { INK } from '../palette.ts';
import { film } from '../parts.ts';
import { ended } from '../queen/ending.ts';
import { LAST_STAGE } from '../queen/queen.ts';
import { lastTailor } from '../queen/wardrobe.ts';

// How she ends, and with her the journey.

const ending = ended(lastTailor());

export default {
  pack: 'farewell',
  size: { width: LAST_STAGE.width, height: LAST_STAGE.height },
  feet: LAST_STAGE.feet,
  outline: INK,
  clips: {
    die: film(
      ending.map(([pose]) => pose),
      { ticks: ending.map(([, ticks]) => ticks) },
    ),
  },
} satisfies EntityDrawing;
