import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

const NOTHING = 'export {};';

/** What Pixi asks of `colord`, the library that reads any colour of CSS: here a colour is a number or `#rrggbb`. */
export const ONLY_HEX = `
  export const extend = () => {};
  export function colord(value) {
    const [, hex] = /^#((?:[\\da-f]{3,4}){1,2})$/i.exec(value) ?? [];
    if (!hex) return { isValid: () => false };
    const [r, g, b, a = 255] = (hex.length < 6 ? hex.replace(/./g, '$&$&') : hex).match(/../g).map((two) => parseInt(two, 16));
    return { isValid: () => true, rgba: { r, g, b, a: a / 255 } };
  }`;

/**
 * What Pixi brings and this game never runs, by its file: other ways of drawing, which it only asks for when there is no
 * WebGL, the loader of its own sheets, and videos. What they share with the rest travelled with the start: 16 kB.
 */
const INSTEAD: Readonly<Record<string, string | ((code: string) => string)>> = {
  'rendering/renderers/gpu/WebGPURenderer.mjs': 'export class WebGPURenderer {}',
  'rendering/renderers/canvas/CanvasRenderer.mjs': 'export class CanvasRenderer {}',
  // See `skipExtensionImports` in render/view.ts.
  'environment-browser/browserAll.mjs': NOTHING,
  'environment-webworker/webworkerAll.mjs': NOTHING,
  'spritesheet/init.mjs': NOTHING,
  // It would only be chosen for a video.
  'rendering/renderers/shared/texture/sources/VideoSource.mjs': `
    export class VideoSource { static extension = 'texture-source'; static test() { return false; } }`,
  // Without the one that draws on a canvas.
  'scene/sprite-tiling/init.mjs': (code) => code.replace(/^.*\bCanvasTilingSpritePipe\b.*$/gm, ''),
  // A list of everything it draws, made again in every frame: only the one that draws on a canvas reads it.
  'rendering/batcher/shared/Batcher.mjs': (code) => code.replace(/^ *batchElements\.push\(element\);$/gm, ''),
  'colord/index.mjs': ONLY_HEX,
  'colord/plugins/names.mjs': 'export default () => {};',
};

/** Leaves those files out of the build. If another version of Pixi no longer has one of them, the build says so. */
export function onlyWebGL(instead = INSTEAD): Plugin {
  const left = new Set<string>();
  return {
    name: 'only-webgl',
    apply: 'build',
    enforce: 'pre',
    buildStart() {
      left.clear();
      for (const file of Object.keys(instead)) left.add(file);
    },
    load(id) {
      const file = /\/(?:pixi\.js\/lib\/|(?=colord\/))(.+)$/.exec(id)?.[1];
      if (!file || !(file in instead)) return null;
      const by = instead[file];
      let code: string;
      if (typeof by === 'string') code = by;
      else {
        const was = readFileSync(id, 'utf8');
        code = by(was);
        if (code === was)
          this.error(`Pixi has changed ${file}: look again at what to take out of it in scripts/build/pixi.ts.`);
      }
      left.delete(file);
      return { code, moduleSideEffects: file.endsWith('init.mjs') };
    },
    buildEnd(error) {
      if (!error && left.size > 0)
        this.error(
          `Pixi no longer has ${[...left].join(', ')}: look for what takes its place in scripts/build/pixi.ts.`,
        );
    },
  };
}
