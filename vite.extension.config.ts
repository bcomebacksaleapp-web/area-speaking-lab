import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const page = (f: string) => fileURLToPath(new URL(`./extension/${f}`, import.meta.url));

// Builds the Edge/Chrome extension popup into extension/build (load that folder with "Load unpacked").
export default defineConfig({
  root: 'extension',
  base: './',
  publicDir: 'public',
  build: {
    outDir: 'build',
    emptyOutDir: true,
    target: 'es2020',
    rollupOptions: {
      input: { popup: page('popup.html'), permission: page('permission.html') },
    },
  },
});
