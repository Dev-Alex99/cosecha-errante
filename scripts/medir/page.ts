interface Meter {
  /** With `gpu`, waits for the graphics card after each frame, to know when it has finished. */
  start(gpu: boolean): void;
  stop(): Frame[];
  /** From here on, looks at how long the page is busy with something that is not a frame. */
  watch(): void;
  /** Ms of the longest time since then. A frame that had to be drawn meanwhile waited for it. */
  blocked(): number;
  /** Everything Pixi has in the scene. */
  sprites(): number;
}

export interface Frame {
  cpu: number;
  /** What a fixed piece of work took right after it: how fast the machine was then. */
  fixed: number;
  image: number;
  draws: number;
}

declare global {
  interface Window {
    __meter: Meter;
  }
}

interface Branch {
  children: Branch[];
}

/**
 * Counts what the game does in each frame. It must be installed before the bench of `pnpm ver`, which stops the clock.
 * Like the bench, it travels as source text: it cannot use anything from outside its own body.
 */
export function installMeter(): void {
  const now = performance.now.bind(performance);
  let frames: Frame[] = [];
  /** Ms: when the page was last seen free, and the longest that it has not been. */
  let free = 0,
    longest = 0,
    watching = false;
  const seen = (until: number): void => {
    longest = Math.max(longest, until - free);
    free = now();
  };
  // A message to itself arrives as soon as whatever is running ends.
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = () => {
    if (!watching) return;
    seen(now());
    port2.postMessage(null);
  };
  const numbers = new Float64Array(4096);
  /** It asks for no memory, or it would count as garbage of the game. */
  const work = (): number => {
    const start = now();
    for (let round = 0; round < 500; round++)
      for (let i = 0; i < numbers.length; i++) numbers[i] = numbers[(i * 31) & 4095] * 0.5 + (i ^ round);
    return now() - start;
  };
  const count = (branch: Branch): number => branch.children.reduce((n, child) => n + count(child), 1);

  window.__meter = {
    start(gpu) {
      const { gl: context } = window.__ce!.view.app.renderer;
      const pixel = new Uint8Array(4);
      frames = [];
      window.__ver.drawn = (cpu) => {
        const start = now();
        // Reading a pixel cannot end before everything that was asked for has been drawn.
        if (gpu && context) context.readPixels(0, 0, 1, 1, context.RGBA, context.UNSIGNED_BYTE, pixel);
        const image = cpu + now() - start;
        // What a frame takes has its own budgets.
        seen(start - cpu);
        frames.push({ cpu, fixed: work(), image, draws: window.__ver.draws });
        free = now();
      };
    },
    stop() {
      window.__ver.drawn = () => {};
      return frames;
    },
    watch() {
      watching = true;
      longest = 0;
      free = now();
      port2.postMessage(null);
    },
    blocked() {
      watching = false;
      return longest;
    },
    sprites: () => count((window.__ce!.view.app as unknown as { stage: Branch }).stage),
  };
}
