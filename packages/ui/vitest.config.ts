import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // next-intl's middleware imports 'next/server' without a file extension, which Node refuses and
    // Vite resolves (src/proxy.test.ts).
    server: { deps: { inline: ['next-intl'] } },
  },
});
