import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// The Workbench reads the shared test vectors and the recorded Testnet evidence
// straight from the repository, so there is one copy of each.
const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig({
  // Relative asset paths: the build works from any folder or static file host.
  base: './',
  plugins: [tailwindcss(), react()],
  resolve: {
    alias: { '@repo': repoRoot },
    // test/cli-parity.test.ts runs packages/cli from source, which has no install here.
    dedupe: ['@coreflow/sdk'],
  },
  server: {
    port: 5173,
    strictPort: false,
    fs: { allow: [repoRoot] },
    ...(process.env.VITE_API_ENABLED === '1'
      ? {
          proxy: {
            '/api': {
              target: 'http://127.0.0.1:8787',
              changeOrigin: false,
            },
          },
        }
      : {}),
  },
  // @coreflow/sdk is linked from packages/sdk, so Vite must pre-bundle it
  // (and its CommonJS dependency @stellar/stellar-base) explicitly.
  optimizeDeps: { include: ['@coreflow/sdk'] },
  build: {
    target: 'es2022',
    sourcemap: true,
    // Keep separate cached vendor chunks for crypto/stellar, motion, and React.
    chunkSizeWarningLimit: 720,
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('framer-motion') || id.includes('motion-')) return 'motion';
          if (id.includes('lucide-react')) return 'icons';
          if (id.includes('@stellar') || id.includes('@noble') || id.includes('sodium')) return 'stellar';
          return 'vendor';
        },
      },
    },
  },
  test: {
    // happy-dom shares Node's typed arrays. Under jsdom, @noble/curves (inside
    // @stellar/stellar-base) rejects the test's Uint8Arrays as foreign objects.
    environment: 'happy-dom',
    setupFiles: ['./test/setup.ts'],
    include: ['test/**/*.test.{ts,tsx}'],
  },
});
