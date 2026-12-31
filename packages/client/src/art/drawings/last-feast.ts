import type { EntityDrawing } from '../drawing.ts';
import { INK } from '../palette.ts';
import { LAST_STAGE } from '../queen/queen.ts';
import { lastDressed } from '../queen/wardrobe.ts';

// What the last Queen eats and lays, and how her gown breaks.

const { eat, swallow, reel, lay, shed } = lastDressed();

export default {
  pack: 'feast',
  size: { width: LAST_STAGE.width, height: LAST_STAGE.height },
  feet: LAST_STAGE.feet,
  outline: INK,
  clips: { eat, swallow, reel, lay, shed },
} satisfies EntityDrawing;
