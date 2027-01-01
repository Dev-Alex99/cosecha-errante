import { defineConfig, loadEnv } from 'vite';
import { packDrawings } from '../../scripts/arte/dev.ts';
import { codeParts } from '../../scripts/build/parts.ts';
import { onlyWebGL, sameInDev } from '../../scripts/build/pixi.ts';
import { devPorts } from '../../scripts/dev-ports.mjs';
import { precompress } from '../../scripts/precompress.ts';

const ports = devPorts();

/** What runs a game: whoever plays on a server never needs it, and what the client also asks is in other files. */
const SIMULATION = /shared\/src\/(systems\/|content\/minds\/|(world|host|encode|orders|recording)\.ts$)/;

export default defineConfig(({ mode }) => {
  const server = loadEnv(mode, import.meta.dirname).VITE_SERVIDOR;
  // Here and not in the game: a wrong address must stop whoever builds it, not whoever plays.
  if (server && !/^(https?|wss?):\/\/[^?#]+$/.test(server))
    throw new Error(`VITE_SERVIDOR must be an address such as https://example.com/folder, not "${server}".`);

  return {
    // Relative, so that the same build works from any folder of any site.
    base: './',
    server: {
      port: ports.client,
      // Moving to the next free port would break the pairing with this worktree's server.
      strictPort: true,
      proxy: { '/ws': { target: `ws://127.0.0.1:${ports.server}`, ws: true } },
    },
    optimizeDeps: { rolldownOptions: { plugins: [sameInDev()] } },
    build: {
      target: 'es2023',
      assetsInlineLimit: 0,
      // Every browser of today asks early by itself for what the start needs. In an older one it only comes a little later.
      // Of each part, code.ts brings all its files: here nothing has to be said of them.
      modulePreload: {
        polyfill: false,
        resolveDependencies: (_file, files, { hostType }) => (hostType === 'html' ? files : []),
      },
      rolldownOptions: {
        // What arrives with the start, together: whatever a part of the code also uses would be one more file. Not main.ts,
        // which waits for what others bring (nor the page, which is the one that names it): if they had to wait for its
        // file, nobody would ever end.
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'game',
                tags: ['$initial'],
                test: (id) => !/\/(index\.html|src\/main\.ts)$/.test(id),
                priority: 1,
              },
              // With all that it uses, also what another part uses too: that one comes after it.
              { name: 'play', test: /\/src\/parts\/play\.ts$/ },
              // What the scene that opens the game and those of its end have in common: whichever comes first brings it.
              { name: 'hill', test: /\/src\/(hill\/|sound\/entrance\.ts)/ },
            ],
          },
        },
      },
    },
    plugins: [onlyWebGL(), codeParts({ solo: SIMULATION }), precompress(), packDrawings()],
  };
});
