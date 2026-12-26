import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';
import type { Plugin } from 'vite';

/** Pictures, sound and fonts are already compressed: doing it again only spends the player's battery. */
const TEXT = /\.(html|js|css|svg|json)$/;

/**
 * Leaves each text file of the build also compressed, next to it, with the names static.ts of the server looks for. Here
 * there is time for the best compression, which would be too slow for each request.
 */
export function precompress(): Plugin {
  let dist = '';
  return {
    name: 'precompress',
    apply: (_config, { command, mode }) => command === 'build' && mode === 'production',
    configResolved(config) {
      dist = resolve(config.root, config.build.outDir);
    },
    // By now the files of public/ are there too.
    async writeBundle() {
      const texts = readdirSync(dist, { recursive: true, encoding: 'utf8' }).filter((path) => TEXT.test(path));
      await Promise.all(
        texts.map(async (path) => {
          const file = join(dist, path);
          const plain = readFileSync(file);
          const params = { [constants.BROTLI_PARAM_SIZE_HINT]: plain.length };
          for (const [extension, bytes] of [
            ['.br', await promisify(brotliCompress)(plain, { params })],
            ['.gz', await promisify(gzip)(plain, { level: 9 })],
          ] as const)
            if (bytes.length < plain.length) writeFileSync(file + extension, bytes);
        }),
      );
    },
  };
}
