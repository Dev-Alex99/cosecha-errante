import type { EntityDrawing } from '../drawing.ts';
import { film } from '../parts.ts';
import type { P } from '../village/pen.ts';
import { bunting } from '../village/props.ts';

// Little flags from one roof to another. They hang from their first end.

const SIZE = { width: 120, height: 100 };
const hung = (to: P, low: number, many: number) =>
  film(
    [0, 1, 2, 1].map((wind) => ({ body: bunting(to, low, many, wind, SIZE).on })),
    { ticks: [16, 8, 14, 8], loop: true },
  );

const drawing: EntityDrawing = {
  pack: 'village',
  size: SIZE,
  feet: { x: 2, y: 40 },
  clips: { short: hung([43, -31], 8, 6), long: hung([113, 30], 14, 13) },
};
export default drawing;
