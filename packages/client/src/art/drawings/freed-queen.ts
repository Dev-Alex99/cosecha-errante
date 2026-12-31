import type { EntityDrawing } from '../drawing.ts';
import { INK } from '../palette.ts';
import { bareClips } from '../queen/bare.ts';
import { STAGE } from '../queen/queen.ts';
import { nestTailor } from '../queen/wardrobe.ts';

// The Queen of the nest without her gown.

export default {
  pack: 'freed',
  size: { width: STAGE.width, height: STAGE.height },
  feet: STAGE.feet,
  outline: INK,
  clips: bareClips(nestTailor()),
} satisfies EntityDrawing;
