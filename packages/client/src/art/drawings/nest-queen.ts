import type { EntityDrawing } from '../drawing.ts';
import { INK } from '../palette.ts';
import { STAGE } from '../queen/queen.ts';
import { nestDressed } from '../queen/wardrobe.ts';

// The Queen of the nest, who wears it. What she does later is in `queen-turns.ts`.

const { rest, walk, climb, back, dive, eat, swallow, reel, raise, gnaw, hurt, burn } = nestDressed();

export default {
  pack: 'boss',
  size: { width: STAGE.width, height: STAGE.height },
  feet: STAGE.feet,
  outline: INK,
  clips: { rest, walk, climb, back, dive, eat, swallow, reel, raise, gnaw, hurt, burn },
} satisfies EntityDrawing;
