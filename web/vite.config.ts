import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Birden çok sayfa: ana sayfa, FPS ölçümü, fareyle çizim.
export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        fps: resolve(__dirname, 'fps.html'),
        draw: resolve(__dirname, 'draw.html'),
      },
    },
  },
});
