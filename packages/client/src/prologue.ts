import { menuScale } from './render/framing.ts';
import type { View } from './render/view.ts';
import { wake } from './sound/audio.ts';
import { ofBrowser } from './storage.ts';

// The call to the scene that opens the game: when it is told, what is seen while it arrives and how it is skipped. All
// the rest comes in its own part of the code (parts/entrance.ts), and nobody waits for it for long.

/** In this browser, that it has already been told. */
const SEEN = 'ce:entrance';
export const isNew = (): boolean => ofBrowser.read(SEEN) === null;
const see = (): void => void ofBrowser.write(SEEN, 'yes');

/** Where it starts, on what the menu already has: what is in the middle, and how many times closer. */
export const FIRST = [-86, 60, 3.1] as const;
/** Seconds that somebody looks at the first shot at most. After them, there is a menu. */
const PATIENCE = 8;
/** Milliseconds, since the finger or the button is lifted, in which another press is still part of the one that skipped it. */
const SAME = 350;
/** Not what is pressed for something else: to go to another window, to load the page again or to change the volume. */
export const isForUs = (e: Event): boolean =>
  !(e instanceof KeyboardEvent) ||
  (!e.ctrlKey && !e.metaKey && !e.altKey && /^(.|Enter|Escape|Backspace|Delete|Arrow.*)$/.test(e.key));

export interface Film {
  /** One more frame. False when it is over. */
  frame(dt: number): boolean;
  /** Whether that is for something of its own, and does not skip it. */
  takes(e: Event): boolean;
  /** Nothing of it is left on the screen, or in memory. */
  close(): void;
}

/**
 * What skips it was over the picture, and at once the menu is there: the click of that same press, or of the second one
 * of two, is not for the button that has appeared under it. With the keyboard there is nothing to wait for.
 *
 * What counts is when each thing was pressed, and not when this runs: a page that is busy closing the scene gets to all
 * of it late, and by touch the click of a press can come after the next one has already gone down.
 */
function guardMenu(skips: PointerEvent): void {
  const over = new AbortController(),
    how = { signal: over.signal, capture: true };
  /** When what skipped it was let go, and when the menu was there to be seen. */
  let lifted = Infinity,
    shown = Infinity;
  /** When each pointer went down for the last time, and the last one of all, for browsers that do not say whose a click is. */
  const downs = new Map([[skips.pointerId, skips.timeStamp]]);
  let last = skips.timeStamp;
  const lifts = (e: Event): void => {
    lifted = Math.min(lifted, e.timeStamp);
  };
  addEventListener('pointerup', lifts, how);
  addEventListener('pointercancel', lifts, how);
  addEventListener(
    'pointerdown',
    (e) => {
      last = e.timeStamp;
      downs.set(e.pointerId, last);
    },
    how,
  );
  addEventListener(
    'click',
    (e) => {
      // The keyboard and the screen readers press without having pressed any point.
      if (e.detail === 0) return;
      if ((downs.get((e as PointerEvent).pointerId) ?? last) >= Math.max(lifted, shown) + SAME) return over.abort();
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    how,
  );
  // By the second one, the first one has been painted.
  requestAnimationFrame(() => requestAnimationFrame(() => (shown = performance.now())));
}

export class Prologue {
  private readonly view: View;
  /** Seconds since it was asked for, while it is not here. */
  private waits = 0;
  private film: Film | null = null;
  /** Null if nobody is looking at it. */
  private telling: AbortController | null = null;

  constructor(view: View) {
    this.view = view;
  }

  get isTold(): boolean {
    return this.telling !== null;
  }

  /** From now on the menu is not seen. `bring` gives null if the scene cannot come, or if nobody waits for it by then. */
  tell(bring: (signal: AbortSignal) => Promise<Film | null>): void {
    if (this.telling) return;
    const { signal } = (this.telling = new AbortController());
    this.waits = 0;
    document.body.dataset.entrance = 'waits';
    const skip = (e: Event): void => {
      // Whoever would wake the sound up may not get to see it.
      wake();
      if (this.film?.takes(e) || !isForUs(e)) return;
      if (e.type === 'keydown') e.preventDefault();
      e.stopImmediatePropagation();
      // Whoever does not want it does not want it tomorrow either.
      see();
      if (e.type === 'pointerdown') guardMenu(e as PointerEvent);
      this.leave();
    };
    for (const type of ['keydown', 'pointerdown']) addEventListener(type, skip, { signal, capture: true });
    void bring(signal).then(
      (film) => {
        if (signal.aborted) return film?.close();
        if (!film) return this.leave();
        see();
        this.film = film;
        document.body.dataset.entrance = '';
      },
      (cause: unknown) => {
        if (!signal.aborted) this.leave();
        reportError(cause);
      },
    );
  }

  /** The menu again, or the game that starts. First of all: whatever fails afterwards, there is something to press. */
  leave(): void {
    const { telling, film, view } = this;
    if (!telling) return;
    telling.abort();
    this.telling = this.film = view.look = null;
    delete document.body.dataset.entrance;
    view.show(null);
    try {
      film?.close();
    } catch (cause) {
      reportError(cause);
    }
  }

  /** Whether it goes on. What fails in one of its frames would fail in the next one too. */
  private goesOn(dt: number): boolean {
    if (!this.film) return (this.waits += dt) <= PATIENCE;
    try {
      return this.film.frame(dt);
    } catch (cause) {
      reportError(cause);
      return false;
    }
  }

  /** One more frame. False if there is nothing to tell, and the menu is what is seen. */
  frame(dt: number): boolean {
    if (!this.telling) return false;
    if (!this.goesOn(dt)) {
      this.leave();
      return false;
    }
    if (this.film) return true;
    const [x, y, close] = FIRST;
    this.view.look = { x, y, scale: menuScale(innerWidth, innerHeight) * close, still: true, dark: 0 };
    this.view.render(dt, null);
    return true;
  }
}
