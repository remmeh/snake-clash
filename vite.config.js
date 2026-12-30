import { defineConfig } from 'vite';

// Use the existing original soundtrack from the repository in both builds.
export default defineConfig(({ mode }) => ({
  base: './',
  assetsInclude: ['**/*.wav'],
  build: mode === 'ipad' ? {
    assetsInlineLimit: 0,
    outDir: 'ios/SnakeClash/WebGame',
    modulePreload: false,
    // A classic bundle can load from WKWebView's local file origin.
    rollupOptions: { output: { format: 'iife' } }
  } : { assetsInlineLimit: 0 }
}));
