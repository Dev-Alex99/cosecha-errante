import type { EntityDrawing } from '../drawing.ts';
import { film } from '../parts.ts';
import { HEN_FEET, HEN_SIZE, hen } from '../village/props.ts';

const pose = (down: number, step?: number) => {
  const { body, ground } = hen(down, step);
  return { body: body.on, ground: ground.on };
};

const drawing: EntityDrawing = {
  pack: 'village',
  size: HEN_SIZE,
  feet: HEN_FEET,
  clips: {
    walk: film([pose(0, 1.5), pose(0.15), pose(0, -1.5), pose(0.15)], { ticks: 3, loop: true }),
    peck: film([pose(0), pose(0.6), pose(1), pose(0.6), pose(1), pose(0.3)], {
      ticks: [28, 2, 3, 2, 3, 2],
      loop: true,
    }),
  },
};
export default drawing;
