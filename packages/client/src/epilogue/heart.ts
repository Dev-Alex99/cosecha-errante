import { HEART } from '../entities/beast.ts';
import { ease, mix } from '../hill/curves.ts';
import type { View } from '../render/view.ts';
import { FALLS } from './script.ts';

/** Its middle, over where it took root. */
const MIDDLE = HEART - 15;
/** Units around it where there is still light when the dark has closed. */
const ROUND = 46;

/** The heart of the beast goes out, seen from above as in the game: the screen goes to it, and the dark after it. */
export function lastBeat(view: View, place: HTMLElement): { draw: (time: number) => void; close: () => void } {
  const { x, y, scale } = view.sight,
    from = { x: x + innerWidth / scale / 2, y: y + innerHeight / scale / 2 },
    look = (view.look = { ...from, scale, still: false, dark: view.scene.lights.dark }),
    dark = document.createElement('i');
  place.prepend(dark);
  const set = (name: string, much: string | number): void => dark.style.setProperty(`--${name}`, String(much));
  return {
    draw(time) {
      const near = ease(time, ...FALLS.nears),
        closes = ease(time, ...FALLS.closes);
      look.x = mix(from.x, 0, near);
      look.y = mix(from.y, MIDDLE, near);
      set('x', `${innerWidth / 2 - look.x * scale}px`);
      set('y', `${innerHeight / 2 + (MIDDLE - look.y) * scale}px`);
      set('wide', `${mix(Math.hypot(innerWidth, innerHeight), ROUND * scale, closes)}px`);
      set('rim', closes);
      set('core', ease(time, ...FALLS.cools));
    },
    close() {
      view.look = null;
      dark.remove();
    },
  };
}
