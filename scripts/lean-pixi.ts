import type { Plugin } from 'vite';

/** Pixi adds its loader of spritesheets as soon as it is imported. The game has its own drawings, in packs. */
const UNUSED = /\/pixi\.js\/lib\/spritesheet\/init\.mjs$/;

/** Leaves out of the build what Pixi brings with it and nobody uses here: 4 kB once compressed. */
export function leanPixi(): Plugin {
  let found = false;
  return {
    name: 'lean-pixi',
    apply: 'build',
    buildStart() {
      found = false;
    },
    load(id) {
      if (!UNUSED.test(id)) return null;
      found = true;
      return { code: '', moduleSideEffects: false };
    },
    // After an update of Pixi it could be in another place, and the page would weigh more without anybody noticing.
    buildEnd(error) {
      if (!error && !found) this.error('Pixi no longer has spritesheet/init.mjs: see scripts/lean-pixi.ts');
    },
  };
}
