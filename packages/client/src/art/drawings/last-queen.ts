import type { EntityDrawing } from '../drawing.ts';
import { INK } from '../palette.ts';
import { LAST_STAGE } from '../queen/queen.ts';
import { lastDressed } from '../queen/wardrobe.ts';

// The Queen that comes back where the journey ends: bigger, and without the horn that she left in the forest.

const { rest, walk, climb, back, dive, raise, gnaw, hurt, burn } = lastDressed();

export default {
  pack: 'return',
  size: { width: LAST_STAGE.width, height: LAST_STAGE.height },
  feet: LAST_STAGE.feet,
  outline: INK,
  clips: { rest, walk, climb, back, dive, raise, gnaw, hurt, burn },
} satisfies EntityDrawing;
