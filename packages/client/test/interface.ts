import type { Assets } from '../src/art/atlas.ts';
import { Facing } from '../src/facing.ts';
import { FeedingNews } from '../src/feeding.ts';
import { iconOf } from '../src/hands.ts';
import { Hud, growLimbs } from '../src/hud.ts';
import { Veil } from '../src/veil.ts';

/** What has been painted on the page. */
export const painted: unknown[] = [];
/** As much of an element as the interface touches. */
export function element() {
  const classes = new Set<string>(),
    vars = new Map<string, string>();
  return {
    style: {
      setProperty: (name: string, value: string) => void vars.set(name, value),
      getPropertyValue: (name: string) => vars.get(name) ?? '',
    },
    dataset: {},
    textContent: '',
    classList: {
      add: (name: string) => void classes.add(name),
      remove: (name: string) => void classes.delete(name),
      toggle(name: string, on: boolean) {
        if (on) classes.add(name);
        else classes.delete(name);
      },
      contains: (name: string) => classes.has(name),
    },
    setAttribute() {},
    replaceChildren() {},
    replaceWith() {},
    /** As wide as what it says. */
    getBoundingClientRect(this: { textContent: string }) {
      return { left: 0, top: 0, right: this.textContent.length * 10, bottom: 20 };
    },
    append() {},
    remove() {},
    prepend() {},
    getContext: () => ({
      clearRect() {},
      drawImage: (picture: unknown) => void painted.push(picture),
      putImageData() {},
    }),
    toDataURL: () => '',
    animate() {},
    checkVisibility: () => true,
  };
}

export class Pixels {
  readonly data: Uint8ClampedArray;
  constructor(width: number, height: number) {
    this.data = new Uint8ClampedArray(4 * width * height);
  }
}

/** The real interface, all at once and with what arrives later, with whatever the test has put in the place of the page. */
export function hudOn(image: (clip: string) => unknown = () => ({ width: 8, height: 8 })): Hud {
  const steps = growLimbs();
  for (;;) {
    const { done, value } = steps.next();
    if (!done) continue;
    const later = { iconOf, facing: new Facing(), feeding: new FeedingNews() },
      hud = Object.assign(new Hud({ image } as unknown as Assets, value), later);
    hud.addVeil(Veil);
    return hud;
  }
}
