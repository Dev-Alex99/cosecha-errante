import { RAMPS } from '../art/palette.ts';
import type { ScreenCard } from './screen.ts';

/** What the beast says to whoever plays for the first time. guide/guide.css moves it. */
export const LESSON_CARDS = {
  /** It asks for something that it had not asked for yet. */
  asks: { sound: 'lessonAsk', motion: 'css' },
  /** It tells of something that comes, or that has a price. */
  warns: { sound: 'lessonWarn', motion: 'css' },
  /** That is done, once more or for good: a bud opens. */
  bud: { sound: 'lessonBud', motion: 'css' },
  /** It is known, and the beast bows. */
  thanks: {
    sound: 'lessonThanks',
    motion: 'css',
    bits: { colors: RAMPS.straw.slice(2), many: 16, wide: 90, up: 46, down: 60, ms: 1100 },
  },
} as const satisfies Record<string, ScreenCard>;
