import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

/**
 * NFR-04: the timing run only (pnpm --filter @reih/pdf-worker time:ten). It needs the network for
 * the map tiles, so pnpm test never runs it.
 */
export default defineConfig({
  test: {
    include: ['test/**/*.timing.ts'],
    testTimeout: 600_000,
    hookTimeout: 180_000,
  },
  plugins: [
    swc.vite({
      module: { type: 'es6' },
      jsc: {
        target: 'es2023',
        parser: { syntax: 'typescript', decorators: true },
        transform: { legacyDecorator: true, decoratorMetadata: true },
      },
    }),
  ],
});
