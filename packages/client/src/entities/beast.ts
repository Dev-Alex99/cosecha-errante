import { beat, type Clip } from '../render/clips.ts';
import type { Light } from '../render/lights.ts';

export const heart: { clip: Clip; light: Light } = {
  clip: { sprite: 'heart', motion: beat },
  light: { radius: 150, color: 0xffb090, night: 1, halo: 0, up: 8 },
};
