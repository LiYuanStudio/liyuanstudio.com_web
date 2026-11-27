import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: resolve(import.meta.dirname),
  test: {
    name: 'cf-api',
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
