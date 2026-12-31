import type { EntityDrawing } from '../drawing.ts';
import { SIGN_FEET, SIGN_SIZE, sign } from '../village/signs.ts';

const still = (of: Parameters<typeof sign>[0]) => ({ ticks: 1, body: sign(of).on });

const drawing: EntityDrawing = {
  pack: 'village',
  size: SIGN_SIZE,
  feet: SIGN_FEET,
  clips: {
    granary: still('granary'),
    seedhouse: still('seedhouse'),
    workshop: still('workshop'),
    inn: still('inn'),
    lookout: still('lookout'),
  },
};
export default drawing;
