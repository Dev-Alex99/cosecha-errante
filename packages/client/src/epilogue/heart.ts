import { HEART } from '../entities/beast.ts';
import { ease, mix } from '../hill/curves.ts';
import type { View } from '../render/view.ts';
import { FALLS } from './script.ts';

/** Its middle, over where it took root. */
const MIDDLE = HEART - 15;
/** Units around it where there is still light when the dark has closed. */
const ROUND = 46;

/** What goes over the game while its last moment is seen, from above. */
export interface Beat {
  draw: (time: number) => void;
  close: () => void;
}

/** Seconds in which the light of the dawn comes out of the heart, and covers it all. Before the scene starts. */
export const SHINES = 1.05;

/** It got there: the screen goes to the heart, and from it comes the light in which the scene begins. */
export function firstLight(view: View, place: HTMLElement): Beat {
  const { x, y, scale } = view.sight,
    from = { x: x + innerWidth / scale / 2, y: y + innerHeight / scale / 2 },
    look = (view.look = { ...from, scale, still: false, dark: view.scene.lights.dark }),
    light = document.createElement('i');
  light.className = 'light';
  place.prepend(light);
  const set = (name: string, much: string | number): void => light.style.setProperty(`--${name}`, String(much));
  return {
    draw(time) {
      const since = time + SHINES,
        near = ease(since, 0, 0.75),
        grows = ease(since, 0.15, SHINES) ** 2;
      look.x = mix(from.x, 0, near);
      look.y = mix(from.y, MIDDLE, near);
      set('x', `${innerWidth / 2 - look.x * scale}px`);
      set('y', `${innerHeight / 2 + (MIDDLE - look.y) * scale}px`);
      set('wide', `${mix(0, Math.hypot(innerWidth, innerHeight) * 0.95, grows)}px`);
    },
    close() {
      view.look = null;
      light.remove();
    },
  };
}

/** The heart of the beast goes out, seen from above as in the game: the screen goes to it, and the dark after it. */
export function lastBeat(view: View, place: HTMLElement): Beat {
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
