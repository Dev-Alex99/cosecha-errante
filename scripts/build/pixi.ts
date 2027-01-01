import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { UNREACHABLE } from './unreachable.ts';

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

/** Where that bracket is closed. */
function closing(code: string, at: number): number {
  const pairs: Readonly<Record<string, string>> = { '(': ')', '{': '}' };
  const open = code[at],
    close = pairs[open];
  for (let deep = 0, i = at; i < code.length; i++) {
    if (code[i] === open) deep++;
    else if (code[i] === close && --deep === 0) return i;
  }
  return -1;
}

const LEFT_OUT = 'pixi-left-out';
/** What is called instead of a method that is not in the build. */
const SAYS = `export function leftOut(name) {
  throw new Error('The build has no ' + name + ' of Pixi: see scripts/build/unreachable.ts');
}`;

/**
 * A file of Pixi in which those methods only say that they are not there. They are not taken away: another class may have
 * one with the same name, which would be called instead, and a property that is not there is set without a word. As it was
 * if it does not have one of them, and then the build stops.
 */
export const hollow =
  (...names: readonly string[]) =>
  (code: string): string => {
    let left = code;
    for (const name of names) {
      // With a getter goes its setter.
      const heads = [...left.matchAll(new RegExp(`^  (?:static )?(?:[gs]et )?${name}(?=\\()`, 'gm'))];
      if (heads.length === 0) return code;
      for (const { index, 0: head } of heads.reverse()) {
        const body = left.indexOf('{', closing(left, index + head.length)),
          takes = / set /.test(` ${head.trim()} `) ? '_' : '';
        left = `${left.slice(0, index)}${head}(${takes}) { leftOut('${name}'); }${left.slice(closing(left, body) + 1)}`;
      }
    }
    return `import { leftOut } from '${LEFT_OUT}';\n${left}`;
  };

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
  'rendering/renderers/gl/WebGLRenderer.mjs': without(
    'GlGraphicsAdaptor',
    'GlColorMaskSystem',
    'GlStencilSystem',
    'GlUboSystem',
  ),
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

/** What the game never gets to, by its file: see unreachable.ts. */
const HOLLOW: typeof INSTEAD = Object.fromEntries(
  [...new Set(UNREACHABLE.flatMap(({ files }) => Object.keys(files)))].map((file) => [
    file,
    hollow(...UNREACHABLE.flatMap(({ files }) => files[file] ?? [])),
  ]),
);
/** The one in which somebody read who calls each of those methods. */
const READ = '8.24.0';

/** Gives those files in the place of the ones of Pixi. `left` loses each one that it gives. */
function swap(instead: typeof INSTEAD, read: string, left?: Set<string>): Required<Pick<Plugin, 'resolveId' | 'load'>> {
  return {
    resolveId: (id) => (id === LEFT_OUT ? `\0${id}` : null),
    load(id) {
      if (id === `\0${LEFT_OUT}`) return SAYS;
      const file = /\/(?:pixi\.js\/lib\/|(?=colord\/))(.+)$/.exec(id)?.[1];
      if (!file || !(file in instead)) return null;
      const about = join(id.slice(0, -file.length), '../package.json');
      if (!file.startsWith('colord/') && existsSync(about)) {
        const { version } = JSON.parse(readFileSync(about, 'utf8')) as { version: string };
        if (version !== read)
          this.error(
            `Pixi is ${version}, and what the build leaves out was read in ${read}. See if something new calls it ` +
              `(scripts/build/unreachable.ts and INSTEAD), and then change READ in scripts/build/pixi.ts.`,
          );
      }
      const by = instead[file];
      let code: string;
      if (typeof by === 'string') code = by;
      else {
        const was = readFileSync(id, 'utf8');
        code = by(was);
        if (code === was)
          this.error(`Pixi has changed ${file}: look again at what to take out of it in scripts/build/pixi.ts.`);
      }
      left?.delete(file);
      return { code, moduleSideEffects: file.endsWith('init.mjs') };
    },
  };
}

/**
 * Leaves those files out of the build. If another version of Pixi no longer has one of them, the build says so, and also if
 * it is not the version that was read: something new may call what is left out.
 */
export function onlyWebGL(instead = { ...INSTEAD, ...HOLLOW }, read = READ): Plugin {
  const left = new Set<string>();
  return {
    name: 'only-webgl',
    apply: 'build',
    enforce: 'pre',
    buildStart() {
      left.clear();
      for (const file of Object.keys(instead)) left.add(file);
    },
    ...swap(instead, read, left),
    buildEnd(error) {
      if (!error && left.size > 0)
        this.error(
          `Pixi no longer has ${[...left].join(', ')}: look for what takes its place in scripts/build/pixi.ts.`,
        );
    },
  };
}

/**
 * For `pnpm dev`, whose Pixi is whole: what the game never gets to says its name there too, so that nobody finds out in the
 * build. Vite keeps Pixi ready from one day to the next, and only looks at the name to know if it is another one.
 */
export const sameInDev = () => ({
  name: `pixi-in-dev-${createHash('sha256')
    .update(JSON.stringify([UNREACHABLE, SAYS, hollow.toString()]))
    .digest('hex')
    .slice(0, 8)}`,
  ...swap(HOLLOW, READ),
});
