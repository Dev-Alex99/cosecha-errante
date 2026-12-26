import { defineConfig } from 'vite';

export default defineConfig({
  server: { port: 5173, host: true, proxy: { '/ws': { target: 'ws://localhost:8787', ws: true } } },
  build: { target: 'es2023', assetsInlineLimit: 0 },
});
