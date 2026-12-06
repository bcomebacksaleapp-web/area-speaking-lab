import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' keeps all asset URLs relative so the app works on GitHub Pages sub-paths.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { target: 'es2020' },
});
