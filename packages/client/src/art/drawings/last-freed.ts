import type { EntityDrawing } from '../drawing.ts';
import { INK } from '../palette.ts';
import { LAST_STAGE } from '../queen/queen.ts';
import { lastBare } from '../queen/wardrobe.ts';

// The last Queen without her gown.

const { rest, run, charge, dash } = lastBare();

export default {
  pack: 'revenge',
  size: { width: LAST_STAGE.width, height: LAST_STAGE.height },
  feet: LAST_STAGE.feet,
  outline: INK,
  clips: { rest, run, charge, dash },
} satisfies EntityDrawing;
