import type { EntityDrawing } from '../drawing.ts';
import { INK } from '../palette.ts';
import { film } from '../parts.ts';
import { fled } from '../queen/ending.ts';
import { mendingClips } from '../queen/mending.ts';
import { STAGE } from '../queen/queen.ts';
import { nestDressed, nestTailor } from '../queen/wardrobe.ts';

// What the Queen of the nest does as her fight goes on: she makes her gown anew, she lays, her gown breaks, and
// she flees.

const { lay, shed } = nestDressed(),
  { mend, torn } = mendingClips(nestTailor()),
  flight = fled(nestTailor());

export default {
  pack: 'turns',
  size: { width: STAGE.width, height: STAGE.height },
  feet: STAGE.feet,
  outline: INK,
  clips: {
    mend,
    torn,
    lay,
    shed,
    flee: film(
      flight.map(([pose]) => pose),
      { ticks: flight.map(([, ticks]) => ticks) },
    ),
  },
} satisfies EntityDrawing;
