import { defineConfig, loadEnv } from 'vite';
import { packDrawings } from '../../scripts/arte/dev.ts';
import { devPorts } from '../../scripts/dev-ports.mjs';
import { leanPixi } from '../../scripts/lean-pixi.ts';
import { precompress } from '../../scripts/precompress.ts';

const ports = devPorts();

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
    build: { target: 'es2023', assetsInlineLimit: 0 },
    plugins: [leanPixi(), precompress(), packDrawings()],
  };
});
