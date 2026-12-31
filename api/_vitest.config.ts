import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // PGlite compiles its WASM on first use, which can exceed the 10s default on a cold machine.
    hookTimeout: 60_000,
    include: ['__tests__/**/*.test.ts'],
  },
});
