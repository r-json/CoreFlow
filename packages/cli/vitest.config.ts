import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      // The longer path first: an alias also matches everything below it.
      '@coreflow/sdk/rpc': path.resolve(import.meta.dirname, '../sdk/dist/rpc.js'),
      '@coreflow/sdk': path.resolve(import.meta.dirname, '../sdk/dist/index.js'),
    },
  },
  test: {
    include: ['test/**/*.test.ts'],
  },
});
