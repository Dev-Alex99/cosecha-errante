import { defineConfig } from 'vite';
import { devPorts } from '../../scripts/dev-ports.mjs';

const ports = devPorts();

export default defineConfig({
  server: {
    port: ports.client,
    // Moving to the next free port would break the pairing with this worktree's server.
    strictPort: true,
    proxy: { '/ws': { target: `ws://127.0.0.1:${ports.server}`, ws: true } },
  },
  build: { target: 'es2023', assetsInlineLimit: 0 },
});
