import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/dist/**', '**/coverage/**', 'dev/data/**', '.superpowers/**', '.docs/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
);
