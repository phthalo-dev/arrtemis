import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/coverage/**',
      'dev/data/**',
      '.superpowers/**',
      '.docs/**',
      'packages/arr-client/src/generated/**',
      'apps/web/src/routeTree.gen.ts',
      'apps/web/mock-public/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: { globals: { process: 'readonly', console: 'readonly' } },
  },
);
