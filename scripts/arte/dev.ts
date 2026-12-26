import { spawn } from 'node:child_process';
import { join, resolve, sep } from 'node:path';
import type { Plugin } from 'vite';

const ROOT = resolve(import.meta.dirname, '../..');
const DRAWINGS = join(ROOT, 'packages/client/src/art/drawings') + sep;

/**
 * With `pnpm dev`, saving a drawing packs it, and the page reloads because the atlas changes. In another process: this
 * one would keep the first version of each drawing it loads.
 */
export function packDrawings(): Plugin {
  return {
    name: 'pack-drawings',
    apply: 'serve',
    configureServer({ watcher }) {
      let busy = false,
        again = false;
      const pack = (): void => {
        again = busy;
        if (busy) return;
        busy = true;
        const child = spawn(process.execPath, [join(ROOT, 'scripts/arte.ts')], {
          stdio: ['ignore', 'ignore', 'inherit'],
        });
        child.on('exit', () => {
          busy = false;
          if (again) pack();
        });
      };
      pack();
      watcher.on('all', (_event, path) => {
        if (path.startsWith(DRAWINGS)) pack();
      });
    },
  };
}
