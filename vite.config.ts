/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';

/**
 * The room builder is a lazy chunk, so the browser would only hear of it once the main script runs.
 * Naming it in the page saves that round trip.
 */
function preloadEnvironment(): Plugin {
  return {
    name: 'preload-environment',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, { bundle }) {
        const chunk = Object.values(bundle ?? {}).find((file) => file.type === 'chunk' && file.name === 'environment');
        if (!chunk) return [];
        return [{ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `./${chunk.fileName}` }, injectTo: 'head' }];
      },
    },
  };
}

export default defineConfig({
  // Relative base: the build is served from a GitHub Pages sub-path.
  base: './',
  publicDir: 'assets',
  plugins: [preloadEnvironment()],
  build: {
    target: 'es2023',
    chunkSizeWarningLimit: 1200,
    // three changes far less often than the game: a new version of the game does not fetch it again.
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }] } } },
  },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
