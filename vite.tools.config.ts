import { defineConfig } from 'vite';

// Bundles the deck validator into one dependency-free Node script for the data repository.
export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify('tools') },
  build: {
    ssr: 'src/tools/validate.ts',
    outDir: 'dist-tools',
    emptyOutDir: true,
    minify: false,
    rollupOptions: { output: { entryFileNames: 'validate.mjs', format: 'es' } },
  },
  ssr: { noExternal: true, target: 'node' },
});
