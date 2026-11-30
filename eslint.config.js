import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/dist', '**/coverage', '**/.tsc-out'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // Only demand `const` when every variable in a destructuring could be const.
    rules: { 'prefer-const': ['error', { destructuring: 'all' }] },
  },
  {
    files: ['packages/engine/**/*.ts'],
    rules: {
      // The engine must stay deterministic: all randomness goes through the seeded RNG in state.
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use the seeded RNG from game state.' },
        {
          object: 'Date',
          property: 'now',
          message: 'The engine must not depend on wall-clock time.',
        },
      ],
    },
  },
  {
    files: ['scripts/**/*.{js,mjs}', '*.{js,ts}', 'apps/server/**/*.ts', 'apps/agent/**/*.ts'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
);
