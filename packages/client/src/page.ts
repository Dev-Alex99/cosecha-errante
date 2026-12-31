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

/**
 * The page does whatever else it had to do, and frames among it, and comes back. Not one in each frame, because a page
 * that nobody looks at has none, nor with a timer, which `pnpm ver` stops.
 */
export const turn = (): Promise<unknown> =>
  new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = resolve;
    port2.postMessage(null);
  });
