import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@coreflow/sdk': path.resolve(import.meta.dirname, '../sdk/dist/index.js'),
    },
  },
  test: {
    include: ['test/**/*.test.ts'],
  },
});
