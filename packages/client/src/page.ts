import { SCREEN_CARDS, type ScreenCard, type ScreenMoment } from './entities/screen.ts';
import { scatter } from './growth/bits.ts';
import { adorn } from './growth/living.ts';
import { play } from './sound/audio.ts';

/** Shows and sounds something of the interface, on whatever it is about. */
export function mark(moment: ScreenMoment, on?: HTMLElement): void {
  const { sound, motion, bits }: ScreenCard = SCREEN_CARDS[moment];
  play(sound);
  if (on && bits) adorn(() => scatter(on, bits));
  if (on && motion && motion !== 'css' && !matchMedia('(prefers-reduced-motion: reduce)').matches)
    on.animate(motion.frames, motion.ms);
}

export const $ = <T extends HTMLElement = HTMLElement>(sel: string): T => document.querySelector<T>(sel)!;

export const OUTDATED = 'Hay una versión nueva del juego. Recarga la página.';
