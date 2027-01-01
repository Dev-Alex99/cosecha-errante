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
 * A file of Pixi without those names, which it only imports and puts on a list. As it was if it does not have one of them,
 * and then the build stops.
 */
export const without =
  (...names: string[]) =>
  (code: string): string =>
    names.every((name) => new RegExp(`^import .*\\b${name}\\b`, 'm').test(code))
      ? names.reduce(
          (left, name) =>
            left
              .replace(new RegExp(`^import .*\\b${name}\\b.*$`, 'gm'), '')
              .replace(new RegExp(`\\b${name}\\b,?`, 'g'), ''),
          code,
        )
      : code;

/** A shader of Pixi is written twice, and WebGL never reads the one for WebGPU. */
const onlyGlProgram = (code: string): string =>
  code.replace(/\bcompileHighShaderGpuProgram\(\{[^]*?\n *\}\)/g, 'undefined');

/**
 * What Pixi brings and this game never runs, by its file: other ways of drawing, which it only asks for when there is no
 * WebGL, the loader of its own sheets, videos, masks and pictures of the screen. It puts all of it on its lists by itself, so
 * the build cannot tell that nobody asks for it: 24 kB.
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
  'scene/sprite-tiling/init.mjs': without('CanvasTilingSpritePipe'),
  // Masks, pictures taken from the screen, what says hello, and two that only pass on to the `GCSystem`.
  'rendering/renderers/shared/system/SharedSystems.mjs': without(
    'AlphaMaskPipe',
    'StencilMaskPipe',
    'ColorMaskPipe',
    'CustomRenderPipe',
    'ExtractSystem',
    'GenerateTextureSystem',
    'HelloSystem',
    'RenderableGCSystem',
    'TextureGCSystem',
  ),
  // It starts the one of the colour masks without asking if it is there.
  'scene/container/RenderGroupSystem.mjs': (code) => code.replace('renderPipes.colorMask.buildStart();', ''),
  'rendering/init.mjs': without('AlphaMask', 'ColorMask', 'StencilMask'),
  // With `pnpm dev` a mask would be seen.
  'rendering/mask/MaskEffectManager.mjs': `
    export class MaskEffectManagerClass {
      getMaskEffect() { throw new Error('The build has no masks: see scripts/build/pixi.ts'); }
      returnMaskEffect() {}
    }
    export const MaskEffectManager = new MaskEffectManagerClass();`,
  'rendering/renderers/gl/WebGLRenderer.mjs': without('GlGraphicsAdaptor', 'GlColorMaskSystem', 'GlStencilSystem'),
  // The clock and the size of an `Application`: here both are of the game.
  'app/init.mjs': NOTHING,
  'rendering/batcher/shared/DefaultShader.mjs': onlyGlProgram,
  'scene/sprite-tiling/shader/TilingSpriteShader.mjs': onlyGlProgram,
  'rendering/renderers/gpu/shader/GpuProgram.mjs': 'export class GpuProgram {}',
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
