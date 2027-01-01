import type { Page } from 'puppeteer-core';
import { loaded } from './live.ts';

// The scene that opens the game, for the tests that look at it with the real clock.
//
// A slow machine gives few frames, and some seconds may go by between a line of a test and the next one. So nobody has to
// guess how far it has got: it stays where it is told to.

/** What the page has of it. By hand: the types of the real ones bring what only Vite understands. */
export interface Told {
  prologue: {
    isTold: boolean;
    film: { time: number; close: () => void; frame: () => boolean } | null;
    frame: (dt: number) => boolean;
    /** Seconds since it was asked for, while it is not here. */
    waits: number;
  };
  sound: {
    library: { buffers: Map<string, unknown> };
    player: { ctx: AudioContext | null; muted: boolean; mixer: { start: (voice: unknown) => void } | null };
  } | null;
  view: {
    isHidden: boolean;
    film: object | null;
    look: object | null;
    sources: Map<string, unknown>;
    later: { want: (none: readonly never[]) => Promise<unknown> };
  };
}
declare global {
  interface Window {
    /** The same as `__ce`. */
    told: () => Told;
    /** The second of the scene where it stops. */
    until: number;
  }
}

/** For what has to happen, however long it takes: it is only for what hangs. */
export const PATIENCE = { timeout: 40_000 };

/**
 * From then on the page takes its time. The scene starts stopped, and nobody gives it up because the menu has been there
 * for a while or the drawings take long, which on a slow machine is what always happens.
 */
export async function takesItsTime(page: Page): Promise<void> {
  await page.evaluateOnNewDocument(() => {
    /** What main.ts calls READS. */
    const READS = 2000;
    const later = window.setTimeout.bind(window) as (run: TimerHandler, ms?: number, ...rest: unknown[]) => number;
    window.setTimeout = ((run: TimerHandler, ms?: number, ...rest: unknown[]) =>
      later(run, ms === READS ? 1e8 : ms, ...rest)) as typeof setTimeout;
    performance.getEntriesByName = () => [];
    window.until = 0;
    let hook: typeof window.__ce;
    Object.defineProperty(window, '__ce', {
      get: () => hook,
      set(now: typeof window.__ce) {
        hook = now;
        const { prologue, view } = now as unknown as Told,
          frame = prologue.frame.bind(prologue);
        prologue.frame = (dt) => {
          const { film } = prologue;
          prologue.waits = 0;
          // It does not start until it can be seen, and what there is before needs time to go.
          return frame(film && !view.isHidden ? Math.max(0, Math.min(dt, window.until - film.time)) : dt);
        };
      },
    });
  });
}

/** Opens the game again, with the scene if it has to be told. */
export async function come(page: Page, search = ''): Promise<void> {
  const { origin } = new URL(page.url());
  await page.goto('about:blank');
  await page.goto(`${origin}/${search}#escena`);
  await ready(page);
}
async function ready(page: Page): Promise<void> {
  await loaded(page);
  await page.evaluate(() => (window.told = () => window.__ce as unknown as Told));
}
/** It is there, and what there was before no longer hides it. */
export const arrives = (page: Page) =>
  page.waitForFunction(() => {
    const { prologue, view } = window.told();
    return prologue.film !== null && !view.isHidden;
  }, PATIENCE);
/** Takes the scene to that moment, further on than where it was, and it stays there. It has been drawn when it ends. */
export const jumps = (page: Page, to: number) =>
  page.evaluate(async (at) => {
    window.until = window.told().prologue.film!.time = at;
    for (let frames = 0; frames < 2; frames++) await new Promise((resolve) => requestAnimationFrame(resolve));
  }, to);
/** It goes on by itself, as it does for everybody, until then. */
export const goesOn = (page: Page, until = 1e6) => page.evaluate((to) => void (window.until = to), until);

/** What there is on the page. */
export const read = (page: Page) =>
  page.evaluate(() => {
    const { prologue, view } = window.told();
    return {
      tells: prologue.isTold,
      time: prologue.film?.time ?? null,
      menu: getComputedStyle(document.querySelector('#menu')!).visibility,
      apart: view.film !== null,
      looks: view.look !== null,
      drawings: view.sources.has('entrance') || view.sources.has('vistas'),
    };
  });
/** Nothing of it is left. */
export const MENU = { tells: false, time: null, menu: 'visible', apart: false, looks: false, drawings: false };
