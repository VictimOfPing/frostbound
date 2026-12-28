import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset paths, so the build also works under a GitHub Pages subpath.
  base: './',
  server: { port: 5182, strictPort: true },
  preview: { port: 5182, strictPort: true },
});
