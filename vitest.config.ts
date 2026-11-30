import { defineConfig } from 'vitest/config';

// Run through `npm test` / `npm run test:watch` (scripts/vitest.mjs) on Windows: it works around a
// drive-letter-casing issue that breaks Vitest when launched from a `c:\` cwd.
export default defineConfig({
  test: {
    include: [
      'packages/*/test/**/*.test.ts',
      'apps/*/src/**/*.test.{ts,tsx}',
      'apps/*/test/**/*.test.ts',
    ],
    // Component tests can assert on readable CSS-module class names (e.g. "buffed").
    css: { include: /\.module\.css$/, modules: { classNameStrategy: 'non-scoped' } },
  },
});
