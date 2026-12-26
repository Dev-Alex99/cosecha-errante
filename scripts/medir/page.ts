interface Meter {
  /** With `gpu`, waits for the graphics card after each frame, to know when it has finished. */
  start(gpu: boolean): void;
  stop(): Frame[];
  /** Everything Pixi has in the scene. */
  sprites(): number;
}

export interface Frame {
  cpu: number;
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
  let draws = 0,
    frames: Frame[] = [];
  const gl = WebGL2RenderingContext.prototype;
  for (const name of [
    'drawArrays',
    'drawElements',
    'drawArraysInstanced',
    'drawElementsInstanced',
    'drawRangeElements',
  ] as const) {
    const draw = gl[name] as (...args: unknown[]) => void;
    Object.defineProperty(gl, name, {
      value(this: WebGL2RenderingContext, ...args: unknown[]) {
        draws++;
        draw.apply(this, args);
      },
    });
  }
  const count = (branch: Branch): number => branch.children.reduce((n, child) => n + count(child), 1);

  window.__meter = {
    start(gpu) {
      const { gl: context } = window.__ce!.view.app.renderer;
      const pixel = new Uint8Array(4);
      draws = 0;
      frames = [];
      window.__ver.drawn = (cpu) => {
        const start = now();
        // Reading a pixel cannot end before everything that was asked for has been drawn.
        if (gpu && context) context.readPixels(0, 0, 1, 1, context.RGBA, context.UNSIGNED_BYTE, pixel);
        frames.push({ cpu, image: cpu + now() - start, draws });
        draws = 0;
      };
    },
    stop() {
      window.__ver.drawn = () => {};
      return frames;
    },
    sprites: () => count((window.__ce!.view.app as unknown as { stage: Branch }).stage),
  };
}
