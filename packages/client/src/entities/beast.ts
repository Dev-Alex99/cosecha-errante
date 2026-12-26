import { beat, type Clip } from '../render/clips.ts';
import type { Light } from '../render/lights.ts';

export const heart: { clip: Clip; light: Light } = {
  clip: { sprite: 'heart', motion: beat },
  light: { radius: 78, color: 0xff6a50, day: 0.12, night: 0.7, up: 4 },
};
