import type { EntityDrawing } from '../drawing.ts';
import { INK } from '../palette.ts';
import { LAST_STAGE } from '../queen/queen.ts';
import { lastBare } from '../queen/wardrobe.ts';

// What stops the last Queen without her gown, and what she does to the heart.

const { stuck, skid, gnaw } = lastBare();

export default {
  pack: 'fury',
  size: { width: LAST_STAGE.width, height: LAST_STAGE.height },
  feet: LAST_STAGE.feet,
  outline: INK,
  clips: { stuck, skid, gnaw },
} satisfies EntityDrawing;
